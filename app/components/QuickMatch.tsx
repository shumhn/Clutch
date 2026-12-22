"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, Check, Crosshair, Radar, Swords, UserRound, X, Zap } from "lucide-react";
import { SEARCH_MS, type Pairing } from "@/lib/matchmaking";
import { TiltPack } from "./holo/ClutchPack";
import "./quick-match.css";

const short = (address: string) => address.slice(0, 4) + "…" + address.slice(-4);

function SetupClock() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span className="qm-clock num" role="timer" title="Room setup time">
      {String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}
    </span>
  );
}

export function MatchStage({
  player, rival, bot, status, children, failed = false, step = 0, warmup = false, connectingBot = false,
}: {
  player: string;
  rival?: string;
  bot?: boolean;
  status: string;
  children?: ReactNode;
  failed?: boolean;
  step?: number;
  warmup?: boolean;
  connectingBot?: boolean;
}) {
  const [taps, setTaps] = useState(0);
  const charge = taps === 0 ? 0 : (taps - 1) % 5 + 1;
  const tap = () => setTaps((count) => count + 1);
  const searching = !bot && !rival && !failed;
  const title = failed ? "Match paused"
    : connectingBot ? "Connecting to House Bot"
    : searching ? "Finding a rival"
    : bot ? "You vs House Bot"
    : "Rival found";
  return (
    <section className="qm" aria-label="Quick match" data-searching={searching} data-connecting-bot={connectingBot} data-warmup={warmup} data-charged={charge === 5}>
      <div className="qm-kicker num"><Swords size={15} /> Quick match{warmup && <SetupClock />}</div>
      <div role="status" aria-atomic="true">
        <h1 className="display">{title}</h1>
        <p className="qm-status" key={status}>{status}</p>
      </div>
      <div className="qm-duel">
        <div className="qm-side">
          <div className="qm-slot">
            {warmup && <button type="button" className="qm-tap" aria-label="Tap your pack to warm up" onClick={tap} />}
            {warmup && taps > 0 && <span key={taps} className="qm-flash" aria-hidden="true">+1</span>}
            <TiltPack src="/clutch-art/clutch-pack-blue.png" alt="" widthClass="qm-pack" accent="#22d3ee30" />
          </div>
          <strong><UserRound size={16} /> You</strong>
          <small className="num">{short(player)}</small>
        </div>
        <div className="qm-center" aria-hidden="true">
          <div className="qm-vs display">VS</div>
        </div>
        <div className="qm-side qm-opponent">
          <div className="qm-slot">
            {bot || rival ? (
              <TiltPack src="/clutch-art/clutch-pack-coral.png" alt="" widthClass="qm-pack" accent="#ff6b4a30" />
            ) : (
              <div className="qm-radar" aria-hidden="true">
                <i /><i /><i /><Crosshair size={28} />
              </div>
            )}
          </div>
          <strong>{bot || connectingBot ? <Bot size={19} /> : rival ? <UserRound size={16} /> : <Radar size={17} />}
            {bot || connectingBot ? "House Bot" : rival ? "Player" : failed ? "Offline" : "Searching"}
          </strong>
          <small className="num">{connectingBot ? "Connecting…" : bot ? "Clutch · devnet" : rival ? short(rival) : "Open seat"}</small>
        </div>
      </div>
      {warmup && (
        <button type="button" className="qm-warmup" onClick={tap} aria-label={`Warm-up, ${charge} of 5 taps. Just for fun.`}>
          <Zap size={15} />
          {charge === 5 ? "Fully charged!" : "Warm-up · tap your pack"}
          <span className="qm-meter" aria-hidden="true">
            {[1,2,3,4,5].map(i => <i key={i} className={i <= charge ? "lit" : ""} />)}
          </span>
          <span className="num">{taps}</span>
        </button>
      )}
      <div className="qm-footer">
        {searching ? (
          <div className="qm-track" aria-hidden="true"><div style={{ animationDuration: SEARCH_MS + "ms" }} /></div>
        ) : !failed && (
          <ol className="qm-steps num" aria-label="Match progress">
            {[bot ? "Bot" : "Rival", "Entry", "Join", "Secure", "Deal"].map((label, i) => (
              <li key={label} aria-current={step === i ? "step" : undefined}
                className={step > i ? "qm-done" : ""}>
                {step > i ? <Check size={13} /> : <i />}{label}
              </li>
            ))}
          </ol>
        )}
        <p className="qm-terms num">5 mock USDC each · 5 rounds · 1 Clutch</p>
        {children}
      </div>
    </section>
  );
}

export default function QuickMatch({
  player, onMatch, onCancel, status, error, botOnly,
}: {
  player: string;
  botOnly: boolean;
  onMatch: (pair: Pairing, ticket: string) => Promise<boolean>;
  onCancel: () => void;
  status: string;
  error: string;
}) {
  const [pair, setPair] = useState<Pairing>();
  const [fallback, setFallback] = useState(false);
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  const matched = useRef(onMatch);
  matched.current = onMatch;

  useEffect(() => {
    const startedAt = Date.now();
    const ticket = crypto.randomUUID().replaceAll("-", "");
    const controller = new AbortController();
    let handedOff = false;
    let disposed = false;
    let submitted = false;
    const post = (leave = false) => fetch("/api/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket, player, leave, startedAt }),
      signal: leave ? undefined : controller.signal,
      keepalive: leave,
    });
    // The first request can wake the public host.
    let timeout = window.setTimeout(() => controller.abort(), botOnly ? 90_000 : 12_000);
    const cancel = () => {
      window.clearTimeout(timeout);
      if (!handedOff) controller.abort();
      if (submitted && !handedOff) {
        submitted = false;
        void post(true).catch(() => {});
      }
    };
    async function search() {
      try {
        if (process.env.NEXT_PUBLIC_QUICK_MATCH_BACKEND) {
          // A sleeping Render service may respond with a loading page or a
          // transient gateway error. Get a live response before reserving a seat.
          while (!controller.signal.aborted) {
            const health = await fetch("/api/clutch-bot", {
              cache: "no-store",
              signal: controller.signal,
            }).then((response) => response.ok ? response.json() : null).catch(() => null);
            if (health?.enabled) break;
            if (health?.enabled === false) throw Error("House Bot is unavailable. Try again shortly.");
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
          }
          controller.signal.throwIfAborted();
        }
        submitted = true;
        for (let i = 0; i < 2; i++) {
          const response = await post();
          const result = await response.json().catch(() => ({}));
          controller.signal.throwIfAborted();
          if (!response.ok) throw Error(result.error || "Matchmaking unavailable. Try again.");
          if (result.fallback) {
            window.clearTimeout(timeout);
            timeout = window.setTimeout(() => controller.abort(), 12_000);
            setFallback(true);
            continue;
          }
          if (!/^[a-f0-9]{32}$/.test(result.match) || (!result.bot && !result.rival)) break;
          // Let the scanner register on fast responses without adding a player search.
          if (botOnly) {
            const remaining = 550 - (Date.now() - startedAt);
            if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
            controller.signal.throwIfAborted();
          }
          setPair(result);
          handedOff = true;
          window.clearTimeout(timeout);
          const entered = await matched.current(result, ticket);
          if (!entered) void post(true).catch(() => {});
          return;
        }
        throw Error("The queue closed. Try again.");
      } catch (e) {
        if (disposed) return;
        setFailure(controller.signal.aborted ? "Connection timed out. Try again." :
          e instanceof Error ? e.message : "Could not connect to the queue.");
        cancel();
      } finally {
        window.clearTimeout(timeout);
      }
    }
    // Skip the discarded Strict Mode effect before submitting a queue ticket.
    const start = window.setTimeout(search, 0);
    window.addEventListener("pagehide", cancel);
    return () => {
      disposed = true;
      window.clearTimeout(start);
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, [player, attempt, botOnly]);

  const issue = failure || error;
  const connectingBot = !pair && !issue && (botOnly || fallback);
  return (
    <MatchStage key={attempt} player={player} rival={pair?.rival} bot={pair?.bot} connectingBot={connectingBot}
      failed={!!issue} step={pair ? 1 : 0}
      status={issue || (pair ? status || "Preparing your entry…"
        : connectingBot ? "Getting the bot’s seat ready on devnet."
        : "Looking for a player for 2 seconds, then the House Bot steps in.")}>
      {failure && <button className="button-primary" onClick={() => {
        setFailure(""); setPair(undefined); setFallback(false); setAttempt((n) => n + 1);
      }}>Try again</button>}
      {(!pair || issue) && <button className="button-secondary" onClick={onCancel}>
        <X size={16} />{issue ? "Back to lobby" : connectingBot ? "Cancel" : "Cancel search"}
      </button>}
    </MatchStage>
  );
}
