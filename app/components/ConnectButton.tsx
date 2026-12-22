"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Copy, LogOut, Wallet, X, Zap } from "lucide-react";
import { useWallet } from "./Providers";
import { detectWallets } from "@/lib/wallet";

const OPTIONS = [
  { name: "Phantom", icon: "/wallets/phantom.svg", url: "https://phantom.com/" },
  { name: "Solflare", icon: "/wallets/solflare.svg", url: "https://solflare.com/" },
] as const;

export default function ConnectButton() {
  const { publicKey, walletName, connecting, connect, disconnect } = useWallet();
  const [modal, setModal] = useState(false);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [guestAvailable, setGuestAvailable] = useState<boolean | null>(null);
  const menuRoot = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const installed = typeof window === "undefined" ? [] : detectWallets();

  useEffect(() => {
    if (!modal) return;
    closeButton.current?.focus();
    fetch("/api/faucet", { cache: "no-store" })
      .then((response) => response.json())
      .then((value) => setGuestAvailable(value.enabled === true))
      .catch(() => setGuestAvailable(false));
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModal(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [modal]);

  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => {
      if (!menuRoot.current?.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);

  const choose = async (name: string) => {
    setError("");
    try {
      await connect(name);
      setModal(false);
      setMenu(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Wallet connection was not completed.");
    }
  };

  const playInstantly = () => {
    if (guestAvailable === true) {
      void choose("Guest");
      return;
    }
    setModal(false);
    window.location.assign("/clutch?demo=1");
  };

  const address = publicKey?.toBase58() ?? "";
  const short = address ? `${address.slice(0, 4)}…${address.slice(-4)}` : "";

  return (
    <>
      {publicKey ? (
        <div className="relative" ref={menuRoot}>
          <button
            type="button"
            onClick={() => setMenu((value) => !value)}
            aria-expanded={menu}
            aria-label={`${walletName ?? "Wallet"} ${short}; open account menu`}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3.5 text-sm font-semibold text-white transition hover:bg-white/[0.14]"
          >
            {walletName === "Guest wallet" ? <Zap size={15} className="text-[#22d3ee]" /> : <Wallet size={15} />}
            <span className="hidden sm:inline">{walletName === "Guest wallet" ? "Guest" : walletName}</span>
            <span className="font-mono text-xs text-white/70">{short}</span>
            <ChevronDown size={14} className="text-white/60" />
          </button>
          {menu && (
            <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-white/15 bg-[#0e1520] p-2 text-sm text-white shadow-2xl">
              <div className="px-3 py-2">
                <p className="font-semibold">{walletName}</p>
                <p className="mt-1 font-mono text-xs text-white/50">{short} · Solana devnet</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(address);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                }}
                className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-white/[0.08]"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Copied address" : "Copy address"}
              </button>
              <button type="button" onClick={() => { setMenu(false); setModal(true); }} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-white/[0.08]">
                <Wallet size={16} /> Switch wallet
              </button>
              <button type="button" onClick={() => { void disconnect(); setMenu(false); }} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-rose-300 hover:bg-white/[0.08]">
                <LogOut size={16} /> Disconnect
              </button>
            </div>
          )}
        </div>
      ) : (
        <button type="button" onClick={() => setModal(true)} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 text-sm font-semibold text-white transition hover:bg-white/[0.14]">
          <Wallet size={16} /> Connect wallet
        </button>
      )}

      {modal && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/75 px-4 py-4 backdrop-blur-sm sm:items-center" onPointerDown={(event) => {
          if (event.target === event.currentTarget) setModal(false);
        }}>
          <div role="dialog" aria-modal="true" aria-labelledby="wallet-title" className="my-auto w-full max-w-[430px] rounded-[28px] border border-white/15 bg-[#0e1520] p-6 text-white shadow-[0_35px_90px_rgba(0,0,0,.65)] sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center rounded-full bg-[#22d3ee] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#03151c]">Solana devnet</p>
                <h2 id="wallet-title" className="mt-2.5 text-2xl font-bold tracking-tight">Choose how to play</h2>
                <p className="mt-1 text-sm text-white/55">Start in one click or use your own wallet.</p>
              </div>
              <button ref={closeButton} type="button" onClick={() => setModal(false)} aria-label="Close wallet dialog" className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white"><X size={20} /></button>
            </div>

            <button type="button" onClick={playInstantly} disabled={connecting} className="mt-7 flex min-h-[72px] w-full items-center gap-4 rounded-2xl bg-[#22d3ee] px-4 text-left text-[#03151c] transition hover:bg-[#67e8f9] disabled:opacity-50">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-black/10"><Zap size={23} /></span>
              <span className="flex-1"><strong className="block text-base">{connecting ? "Setting up your wallet…" : "Play instantly"}</strong><span className="block text-xs font-medium opacity-65">{guestAvailable === true ? "Browser guest wallet · 100 mock USDC on local devnet" : "Wallet-free practice · no tokens or transactions"}</span></span>
              <span className="text-xl">↗</span>
            </button>

            <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em] text-white/35"><span className="h-px flex-1 bg-white/10" />or connect a wallet<span className="h-px flex-1 bg-white/10" /></div>
            <div className="space-y-2">
              {OPTIONS.map((option) => {
                const ready = installed.some((wallet) => wallet.name === option.name);
                const content = <><img src={option.icon} alt="" width={36} height={36} className="size-9 rounded-xl" /><span className="flex-1 text-left text-[15px] font-semibold">{option.name}</span><span className="text-xs text-white/45">{ready ? "Connect" : "Install ↗"}</span>{ready && <ChevronDown size={16} className="-rotate-90 text-white/45" />}</>;
                return ready ? (
                  <button key={option.name} type="button" onClick={() => void choose(option.name)} disabled={connecting} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 transition hover:border-white/25 hover:bg-white/[0.08] disabled:opacity-50">{content}</button>
                ) : (
                  <a key={option.name} href={option.url} target="_blank" rel="noreferrer" className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 transition hover:border-white/25 hover:bg-white/[0.08]">{content}</a>
                );
              })}
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
            <p className="mt-6 text-xs leading-relaxed text-white/45">{guestAvailable === true ? "Guest keys stay in this browser. Clearing browser data loses access. Devnet mock tokens have no cash value." : "Practice uses no wallet. For an on-chain match, connect a funded Solana devnet wallet."}</p>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
