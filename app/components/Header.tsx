"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useConnection, useWallet } from "./Providers";
import ConnectButton from "./ConnectButton";
import { USDC_MINT } from "@/lib/consts";
import Link from "next/link";
import { Plus } from "lucide-react";
import BrandMark from "./BrandMark";

export default function Header() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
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
      .then((v) => setFaucetAvailable(v.enabled === true))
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
    } catch (e: any) {
      setFaucetError(e.message ?? "Funds could not be added. Try again.");
    } finally {
      setFaucetBusy(false);
    }
  }, [publicKey]);

  useEffect(() => {
    if (!faucetAvailable || !publicKey || sol == null || usdc == null)
      return;
    const address = publicKey.toBase58();
    if ((sol >= 0.05 && usdc >= 5) || autoAttempted.current.has(address)) return;
    autoAttempted.current.add(address);
    void faucet();
  }, [faucetAvailable, publicKey, sol, usdc, faucet]);

  return (
    <header className="site-header">
      <div className="page-container header-inner">
        <Link href="/" aria-label="Clutch home">
          <BrandMark />
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <Link href="/clutch" className="nav-active">
            Play
          </Link>
          <Link href="/clutch#how-it-works">
            How to play
          </Link>
          <Link href="/clutch#odds">
            Prize odds
          </Link>
        </nav>
        <div className="header-actions">
          {publicKey && (
            <>
              <span className="wallet-balance" title="Devnet SOL and Clutch mock USDC. Wallet apps may hide unverified mock tokens.">
                {sol == null ? "—" : `${sol.toFixed(3)} SOL`} ·{" "}
                {usdc == null ? "—" : `${usdc.toLocaleString()} mock USDC`}
              </span>
              {faucetAvailable && (
                <button
                  onClick={faucet}
                  disabled={faucetBusy}
                  className="funds-button"
                  title="Local demo: up to 0.06 devnet SOL and 12 mock USDC when low"
                >
                  <Plus size={14} />
                  {faucetBusy ? "Adding…" : "Get funds"}
                </button>
              )}
            </>
          )}
          <ConnectButton />
        </div>
      </div>
      {faucetError && (
        <div className="page-container pb-3 text-sm text-red-400" role="alert">
          {faucetError}
        </div>
      )}
      {faucetMsg && !faucetError && (
        <div className="page-container pb-3 text-sm text-emerald-300" role="status">
          {faucetMsg}
        </div>
      )}
      {publicKey && (
        <div className="page-container mobile-funding-status" aria-label="Devnet balances">
          {sol == null ? "—" : `${sol.toFixed(3)} devnet SOL`} ·{" "}
          {usdc == null ? "—" : `${usdc.toLocaleString()} mock USDC`}
        </div>
      )}
    </header>
  );
}
