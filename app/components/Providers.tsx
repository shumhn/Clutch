"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Connection,
  Keypair,
  PublicKey,
  SendTransactionError,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import { BASE_RPC } from "@/lib/consts";
import { detectWallets, InjectedWallet } from "@/lib/wallet";

/** One shared base-layer (devnet) connection. */
export const baseConnection = new Connection(BASE_RPC, "confirmed");
const GUEST_KEY = "clutch.guest.devnet.v1";
const WALLET_CHOICE = "clutch.wallet.choice.v1";

function guestWallet() {
  const saved = localStorage.getItem(GUEST_KEY);
  if (saved) {
    try {
      return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved)));
    } catch {
      throw new Error("This browser's guest wallet could not be restored. Do not clear its data if you need to recover the devnet wallet.");
    }
  }
  const key = Keypair.generate();
  localStorage.setItem(GUEST_KEY, JSON.stringify(Array.from(key.secretKey)));
  return key;
}

export interface WalletCtxValue {
  publicKey: PublicKey | null;
  walletName: string | null;
  connecting: boolean;
  connect: (name?: string) => Promise<void>;
  disconnect: () => Promise<void>;
  /** Adapter-compatible: sign + send (caller confirms). */
  sendTransaction: (
    tx: Transaction,
    connection?: Connection,
    onStage?: (stage: "wallet" | "submitting") => void,
  ) => Promise<{ signature: string; blockhash: string; lastValidBlockHeight: number }>;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
  signAllTransactions: (txs: Transaction[]) => Promise<Transaction[]>;
}

const WalletContext = createContext<WalletCtxValue | null>(null);

/** Drop-in replacement for @solana/wallet-adapter-react's useWallet. */
export function useWallet(): WalletCtxValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet outside Providers");
  return ctx;
}

/** Drop-in replacement for the adapter's useConnection. */
export function useConnection() {
  return { connection: baseConnection };
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const [publicKey, setPublicKey] = useState<PublicKey | null>(null);
  const [walletName, setWalletName] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [injected, setInjected] = useState<InjectedWallet | null>(null);
  const [guest, setGuest] = useState<Keypair | null>(null);

  const connect = useCallback(async (name?: string) => {
    setConnecting(true);
    try {
      if (name === "Guest" || (!name && detectWallets().length === 0)) {
        const funding = await fetch("/api/faucet", { cache: "no-store" }).then((response) => response.json());
        if (!funding.enabled) throw new Error("Guest funding is temporarily unavailable. Please try again shortly or connect a devnet wallet.");
        const key = guestWallet();
        const response = await fetch("/api/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: key.publicKey.toBase58() }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Guest funds could not be added. Try again.");
        setInjected(null);
        setGuest(key);
        setPublicKey(key.publicKey);
        setWalletName("Guest wallet");
        localStorage.setItem(WALLET_CHOICE, "Guest");
        return;
      }
      const wallets = detectWallets();
      const chosen = name
        ? wallets.find((w) => w.name === name)
        : wallets[0];
      if (!chosen) {
        throw new Error(
          "Wallet extension not detected. Use Play instantly or install Phantom or Solflare.",
        );
      }
      const res = await chosen.provider.connect();
      const pk: PublicKey = res?.publicKey ?? chosen.provider.publicKey;
      setInjected(chosen);
      setGuest(null);
      setPublicKey(pk);
      setWalletName(chosen.name);
      localStorage.setItem(WALLET_CHOICE, chosen.name);

      chosen.provider.on?.("accountChanged", (pk: PublicKey | null) => {
        if (localStorage.getItem(WALLET_CHOICE) !== chosen.name) return;
        if (pk) setPublicKey(pk);
        else {
          setPublicKey(null);
          setWalletName(null);
          setInjected(null);
          localStorage.removeItem(WALLET_CHOICE);
        }
      });
      chosen.provider.on?.("disconnect", () => {
        if (localStorage.getItem(WALLET_CHOICE) !== chosen.name) return;
        setPublicKey(null);
        setWalletName(null);
        setInjected(null);
        localStorage.removeItem(WALLET_CHOICE);
      });
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await injected?.provider?.disconnect();
    } catch {}
    setPublicKey(null);
    setWalletName(null);
    setInjected(null);
    setGuest(null);
    localStorage.removeItem(WALLET_CHOICE);
  }, [injected]);

  // Restore the chosen devnet guest or a previously trusted extension.
  useEffect(() => {
    const preferred = localStorage.getItem(WALLET_CHOICE);
    if (preferred === "Guest") {
      try {
        const key = guestWallet();
        setGuest(key);
        setPublicKey(key.publicKey);
        setWalletName("Guest wallet");
      } catch { /* The guest key is never replaced silently. */ }
      return;
    }
    const wallets = detectWallets();
    const w = wallets.find((wallet) => wallet.name === preferred) ?? wallets[0];
    w?.provider
      ?.connect?.({ onlyIfTrusted: true })
      .then((res: any) => {
        const pk: PublicKey = res?.publicKey ?? w.provider.publicKey;
        if (pk) {
          setInjected(w);
          setPublicKey(pk);
          setWalletName(w.name);
        }
      })
      .catch(() => {});
  }, []);

  const value = useMemo<WalletCtxValue>(
    () => ({
      publicKey,
      walletName,
      connecting,
      connect,
      disconnect,
      sendTransaction: async (tx, connection = baseConnection, onStage) => {
        if ((!injected && !guest) || !publicKey) throw new Error("wallet not connected");
        const { context, value: { blockhash, lastValidBlockHeight } } =
          await connection.getLatestBlockhashAndContext("confirmed");
        tx.recentBlockhash = blockhash;
        tx.feePayer = publicKey;
        onStage?.("wallet");
        const signed = guest ? tx : await injected!.provider.signTransaction(tx);
        if (guest) signed.partialSign(guest);
        onStage?.("submitting");
        try {
          const raw = signed.serialize();
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              const signature = await connection.sendRawTransaction(raw, {
                preflightCommitment: "confirmed",
                minContextSlot: context.slot,
                maxRetries: 3,
              });
              return { signature, blockhash, lastValidBlockHeight };
            } catch (error) {
              const message = error instanceof SendTransactionError
                ? error.transactionError.message
                : error instanceof Error ? error.message : "";
              if (
                attempt === 2 ||
                !/blockhash not found|minimum context slot|node is behind/i.test(message)
              ) throw error;
              // Retry the same signed bytes: this cannot create a second match.
              await new Promise((resolve) => setTimeout(resolve, 450));
            }
          }
          throw new Error("Could not submit match transaction. Try again.");
        } catch (error) {
          if (!(error instanceof SendTransactionError)) throw error;
          const logs: string[] = [
            ...((await error.getLogs(connection).catch(() => [])) ?? []),
          ];
          let simulationError: unknown;
          if (!logs.length) {
            try {
              const transaction = VersionedTransaction.deserialize(signed.serialize());
              const simulation = await connection.simulateTransaction(transaction, {
                commitment: "confirmed",
                replaceRecentBlockhash: true,
                sigVerify: false,
              });
              simulationError = simulation.value.err;
              logs.push(...(simulation.value.logs ?? []));
            } catch {
              // The original RPC error is still useful if diagnostics are unavailable.
            }
          }
          const programError = logs.find((line) =>
            /Error Code:|Error:|custom program error|insufficient funds/i.test(line),
          );
          const technicalDetail = programError ??
            (simulationError ? JSON.stringify(simulationError) : error.transactionError.message);
          const detail = /InsufficientFundsForFee|insufficient funds|attempt to debit an account/i.test(technicalDetail)
            ? "Not enough devnet SOL for match rent and network fees. Add devnet SOL, then try again."
            : simulationError === null && !logs.length
              ? "RPC preflight failed, but a fresh simulation passed. This looks temporary; try again."
              : technicalDetail;
          throw new Error(`Match transaction failed: ${detail}`);
        }
      },
      signTransaction: async (tx) => {
        if (guest) { tx.partialSign(guest); return tx; }
        if (!injected) throw new Error("wallet not connected");
        return injected.provider.signTransaction(tx);
      },
      signAllTransactions: async (txs) => {
        if (guest) return txs.map((tx) => { tx.partialSign(guest); return tx; });
        if (!injected) throw new Error("wallet not connected");
        return injected.provider.signAllTransactions(txs);
      },
    }),
    [publicKey, walletName, connecting, connect, disconnect, injected, guest],
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}
