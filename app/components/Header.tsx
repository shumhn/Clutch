"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useConnection, useWallet } from "./Providers";
import ConnectButton from "./ConnectButton";
import { USDC_MINT } from "@/lib/consts";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import BrandMark from "./BrandMark";
import MusicToggle from "./MusicToggle";

export default function Header() {
  const pathname = usePathname();
  if (pathname !== "/clutch/demo") return <ArenaHeader />;

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#070b12]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1220px] items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/clutch" aria-label="Clutch Arena">
          <BrandMark />
        </Link>
        <MusicToggle />
      </div>
    </header>
  );
}

function ArenaHeader() {
  const { connection } = useConnection();
  const { publicKey, walletName } = useWallet();
  const [usdc, setUsdc] = useState<number | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [faucetAvailable, setFaucetAvailable] = useState(false);
  const [faucetBusy, setFaucetBusy] = useState(false);
  const [faucetMsg, setFaucetMsg] = useState<string | null>(null);
  const [faucetError, setFaucetError] = useState<string | null>(null);
  const autoAttempted = useRef(new Set<string>());

  useEffect(() => {
    fetch("/api/faucet", { cache: "no-store" })
      .then((r) => r.json())
      .then((v) => setFaucetAvailable(v.enabled === true && v.repeatable === true))
      .catch(() => setFaucetAvailable(false));
  }, []);

  useEffect(() => {
    if (!publicKey) {
      setUsdc(null);
      setSol(null);
      return;
    }
    let stop = false;
    const load = async () => {
      try {
        const ata = getAssociatedTokenAddressSync(USDC_MINT, publicKey);
        const [balance, token] = await Promise.all([
          connection.getBalance(publicKey),
          connection.getTokenAccountBalance(ata).catch(() => null),
        ]);
        if (!stop) {
          setSol(balance / 1e9);
          setUsdc(token?.value.uiAmount ?? 0);
        }
      } catch {
        if (!stop) {
          setSol(null);
          setUsdc(null);
        }
      }
    };
    load();
    const t = setInterval(load, 10_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [connection, publicKey, faucetMsg]);

  const faucet = useCallback(async () => {
    if (!publicKey) return;
    setFaucetBusy(true);
    setFaucetError(null);
    try {
      const r = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: publicKey.toBase58() }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "faucet failed");
      setFaucetMsg(`Ready: ${j.sol.toFixed(3)} devnet SOL · ${j.mockUsdc} mock USDC`);
    } catch (e: unknown) {
      setFaucetError(
        e instanceof Error ? e.message : "Funds could not be added. Try again.",
      );
    } finally {
      setFaucetBusy(false);
    }
  }, [publicKey]);

  useEffect(() => {
    if (!faucetAvailable || walletName !== "Guest wallet" || !publicKey || sol == null || usdc == null) return;
    const address = publicKey.toBase58();
    if ((sol >= 0.05 && usdc >= 5) || autoAttempted.current.has(address)) return;
    autoAttempted.current.add(address);
    void faucet();
  }, [faucetAvailable, walletName, publicKey, sol, usdc, faucet]);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#070b12]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1220px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
        <Link href="/" aria-label="Clutch home" className="shrink-0 max-[359px]:[&_.subhead]:hidden">
          <BrandMark />
        </Link>

        {/* Centered floating pill nav (distinct from PnL Royale's left-aligned links) */}
        <nav
          className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-[#0e1520]/90 p-1 md:flex"
          aria-label="Main navigation"
        >
          <Link
            href="/clutch"
            className="rounded-full bg-[#22d3ee] px-4 py-1.5 text-xs font-semibold text-[#03151c] transition-colors"
          >
            Arena
          </Link>
          <Link
            href="/clutch#odds"
            className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#94a3b8] transition-colors hover:text-white"
          >
            Pull odds
          </Link>
          <Link
            href="/clutch#how-it-works"
            className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[#94a3b8] transition-colors hover:text-white"
          >
            Rules
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <MusicToggle />
          <span className="hidden items-center gap-1.5 rounded-full bg-[#00F5A0] px-3 py-1 text-[11px] font-bold tracking-wide text-[#022014] shadow-[0_0_20px_-6px_#00F5A0] sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#022014]" />
            Devnet
          </span>

          {publicKey && (
            <>
              <span
                className="num hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0e1520] px-3 py-1.5 text-xs text-white/90 lg:flex"
                title="Devnet SOL and Clutch mock USDC"
              >
                <img src="/brand/usdc.svg" alt="" width={14} height={14} className="rounded-full" />
                {usdc == null ? "—" : `${usdc.toLocaleString()}`}
                <span className="text-[#64748b]">·</span>
                <span className="text-[#94a3b8]">{sol == null ? "—" : `${sol.toFixed(2)} SOL`}</span>
              </span>
              {faucetAvailable && walletName === "Guest wallet" && (
                <button
                  onClick={faucet}
                  aria-label={faucetBusy ? "Adding funds" : "Faucet"}
                  disabled={faucetBusy}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-white/10 bg-white/[0.07] px-3 text-xs font-semibold text-white transition-colors hover:border-[#22d3ee]/40 hover:bg-white/[0.12] disabled:opacity-40"
                >
                  <Plus size={13} />
                  <span className="hidden sm:inline">{faucetBusy ? "Adding…" : "Faucet"}</span>
                </button>
              )}
            </>
          )}

          <ConnectButton />
        </div>
      </div>

      {faucetError && (
        <div className="mx-auto max-w-[1220px] px-4 pb-3 text-xs text-[#ff6b4a] sm:px-6" role="alert">
          {faucetError}
        </div>
      )}
      {faucetMsg && !faucetError && (
        <div className="mx-auto max-w-[1220px] px-4 pb-3 text-xs text-[#22d3ee] sm:px-6" role="status">
          {faucetMsg}
        </div>
      )}
    </header>
  );
}
