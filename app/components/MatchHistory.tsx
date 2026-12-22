"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronDown, Copy, RefreshCw } from "lucide-react";
import { useConnection } from "./Providers";
import { TEE, type State } from "@/lib/clutch-chain";
import { fetchHistory, savedReceipts, type Network, type Receipt } from "@/lib/match-history";

function HistoryRow({ row, network }: { row: Receipt; network: Network }) {
  const [copied, setCopied] = useState("");
  const sig = row.signature;
  const explorer = new URL(`https://explorer.solana.com/tx/${sig}`);
  if (network === "MagicBlock") {
    // Use the public receipt endpoint. The authenticated game RPC stays in Clutch.
    explorer.searchParams.set("cluster", "custom");
    explorer.searchParams.set("customUrl", TEE);
  } else {
    explorer.searchParams.set("cluster", "devnet");
  }
  return (
    <details className="group border-t border-white/10">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-3 text-sm">
        <ChevronDown size={15} className="shrink-0 text-slate-400 group-open:rotate-180" />
        <span className="min-w-0 flex-1">
          {row.label}
          <span className="num block text-[11px] text-slate-400">{sig.slice(0,8)}…{sig.slice(-8)}</span>
        </span>
        <span className={row.status === "Confirmed" ? "text-emerald-300" :
          row.status === "Failed" ? "text-orange-300" : "text-slate-400"}>{row.status}</span>
      </summary>
      <div className="pb-4 pl-5 text-xs text-slate-300">
        <p>{network === "Solana" ? "Solana devnet" : "MagicBlock private rollup"} {row.slot ? " · Slot " + row.slot : " · Saved on this device"}</p>
        <p className="num my-2 select-all break-all">{sig}</p>
        {row.error && <p className="num mb-2 break-all text-orange-300">{row.error}</p>}
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-cyan-300">
          <button className="inline-flex items-center gap-1 py-1" type="button" onClick={async () => {
            try {
              await navigator.clipboard.writeText(sig);
              setCopied("Copied");
            } catch { setCopied("Select signature above"); }
          }}>
            {copied === "Copied" ? <Check size={13} /> : <Copy size={13} />}
            {copied || "Copy signature"}
          </button>
          <a className="inline-flex items-center gap-1" target="_blank" rel="noreferrer"
            href={explorer.toString()}>
            {network === "Solana" ? "Solana Explorer" : "Explorer · MagicBlock RPC"} <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </details>
  );
}

export default function MatchHistory({ id, state }: { id: string; state: State }) {
  const { connection } = useConnection();
  const [network, select] = useState<Network>("Solana");
  const [refresh, reload] = useState(0);
  const [records, setRecords] = useState<{ network: Network; rows: Receipt[] }>({ network, rows: [] });
  const rows = records.network === network ? records.rows : [];
  const [loading, setLoading] = useState(true);
  const [partial, setPartial] = useState(false);
  // The parent polls the room. Only use its immutable final players and sessions.
  const snapshot = useRef(state);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const setRows = (next: Receipt[]) => setRecords({ network, rows: next });
    const saved = savedReceipts(id, network);
    setRecords(prev => prev.network === network && prev.rows.length ? prev : { network, rows: saved });
    setLoading(true);
    setPartial(false);
    const timer = setTimeout(() => {
      fetchHistory(connection, id, snapshot.current, network, signal, setRows)
        .then(incomplete => { if (!signal.aborted) setPartial(incomplete); })
        .catch(() => { if (!signal.aborted) setPartial(true); })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [connection, id, network, refresh]);

  // Session SOL can return a few slots after the last prize. Recheck once.
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current || network !== "Solana" || loading || !rows.length) return;
    const returned = rows.filter(row => row.label.startsWith("Return session SOL") &&
      row.status === "Confirmed").length;
    if (returned >= snapshot.current.sessions.length) return;
    const timer = setTimeout(() => {
      checked.current = true;
      reload(n => n + 1);
    }, 7500);
    return () => clearTimeout(timer);
  }, [network, loading, rows]);

  const failures = rows.filter(r => r.status === "Failed").length;
  return (
    <section aria-label="Match transactions" className="surface mx-auto mt-8 max-w-xl p-4 text-left text-white sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Match transactions</h2>
        <button type="button" aria-label="Refresh transactions" onClick={() => reload(n => n + 1)}
          className="inline-flex items-center gap-1 py-2 text-sm text-cyan-300">
          <RefreshCw size={14} className={loading ? "motion-safe:animate-spin" : ""} /> Refresh
        </button>
      </div>
      <div className="my-3 flex gap-1 rounded-full bg-black/30 p-1">
        {(["Solana", "MagicBlock"] as const).map(label => (
          <button key={label} type="button" aria-pressed={network === label} onClick={() => select(label)}
            className="flex-1 rounded-full py-2 text-sm font-semibold text-slate-300 aria-pressed:bg-cyan-400 aria-pressed:text-slate-950">
            {label === "Solana" ? "Solana devnet" : "MagicBlock"}
          </button>
        ))}
      </div>
      <p className="text-xs leading-5 text-slate-400">
        {network === "Solana" ? "Entries, settlement and session returns. Late returns may take a few seconds to appear." :
          "Private rollup activity, including draws and player moves. Explorer may ask you to approve the MagicBlock RPC."}
      </p>
      <p className="num my-3 text-xs text-slate-300" role="status">
        {rows.length} transactions · {failures} failed {loading && " · Syncing…"}
      </p>
      {partial && <p className="mb-3 text-sm text-amber-300">Some records are unavailable. Refresh to check again.</p>}
      {failures > 0 && <p className="mb-3 text-xs text-slate-400">Failed attempts are listed alongside successful transactions. The result above reflects the final match state.</p>}
      <div key={network} className="max-h-96 overflow-y-auto">
        {rows.map(row => <HistoryRow key={row.signature} row={row} network={network} />)}
      </div>
    </section>
  );
}
