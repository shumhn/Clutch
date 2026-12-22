"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import { tierByMultiplier } from "@/lib/holo-tokens";
import { HoloCard, HoloCardBack } from "./holo/HoloCard";
import "./clutch-replay.css";

const STARTING_POINTS = 3;
const RIVAL_TOTAL = 5;
const ORIGINAL_CARD = 1;
const REPLAY_CARD = 5;
const ORIGINAL_TOTAL = STARTING_POINTS + ORIGINAL_CARD;
const REPLAY_TOTAL = STARTING_POINTS + REPLAY_CARD;
const REVEAL_MS = 960;
const originalTier = tierByMultiplier(ORIGINAL_CARD);
const replayTier = tierByMultiplier(REPLAY_CARD);

type Phase = "ready" | "revealing" | "won" | "kept";

export default function ClutchExplainer() {
  const [phase, setPhase] = useState<Phase>("ready");
  const firstChoice = useRef<HTMLButtonElement>(null);
  const reset = useRef<HTMLButtonElement>(null);
  const interacted = useRef(false);
  const revealing = phase === "revealing";
  const won = phase === "won";
  const finished = won || phase === "kept";

  useEffect(() => {
    if (!interacted.current || revealing) return;
    (finished ? reset : firstChoice).current?.focus({ preventScroll: true });
  }, [revealing, finished]);

  useEffect(() => {
    if (!revealing) return;
    const timer = window.setTimeout(() => setPhase("won"), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [revealing]);

  function choose(move: "keep" | "clutch") {
    if (phase !== "ready") return;
    interacted.current = true;
    if (move === "keep") {
      setPhase("kept");
      return;
    }
    setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "won" : "revealing");
  }

  return (
    <section
      id="what-is-clutch"
      aria-labelledby="what-is-clutch-title"
      className="cl-section-anchor grid items-center gap-6 border-y border-white/10 py-8 sm:gap-8 sm:py-12 lg:grid-cols-2 lg:gap-12"
    >
      <div>
        <h2 id="what-is-clutch-title" className="display text-[clamp(1.5rem,5vw,3rem)] leading-tight text-[var(--color-fg)]">
          <span className="block">Down 4–5.</span>
          <span className="block text-[var(--color-accent)]">One shot left.</span>
        </h2>
        <p className="subhead mt-4 max-w-lg text-lg text-slate-200 sm:text-xl">
          It’s the final round. Your <strong className="text-white">1×</strong> leaves you a point short. Call Clutch, pull a <strong className="text-white">5×</strong>, and you win <strong className="text-[var(--color-accent)]">8–5</strong>.
        </p>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">
          Clutch is a five-round stock card duel against a friend or the House Bot. Once per match, you can burn the card you just revealed and take a hidden replacement. A 0× can leave you further behind. Do you spend it on a bad pull now or save it for the last round?
        </p>
        <Link href="/clutch/demo" className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--color-accent)] hover:underline">
          Play all five rounds in the demo <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="clutch-replay relative isolate overflow-hidden rounded-3xl border border-white/15 bg-[var(--color-surface)] p-4 sm:p-6" data-phase={phase}>
        <div
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_28%_48%,rgba(34,211,238,.15),transparent_55%),radial-gradient(ellipse_at_76%_82%,rgba(255,107,74,.08),transparent_52%)]"
          aria-hidden="true"
        />
        {won && <div className="clutch-replay-flare" aria-hidden="true" />}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 pb-3">
          <h3 className="subhead text-xl font-semibold text-[var(--color-fg)]">Can you come back?</h3>
          <span className="num text-xs text-[var(--color-muted)]">5× replay · Final round</span>
        </div>

        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-4 sm:gap-6 sm:py-6">
          <div className="clutch-replay-cards" aria-hidden="true">
            {!won && (
              <div className={revealing ? "clutch-replay-discard" : undefined}>
                <HoloCard symbol="NVDAx" rarity={originalTier.key} mult={`${ORIGINAL_CARD}×`} subtitle={originalTier.label} metaLeft="Final card" width={110} />
              </div>
            )}
            {(revealing || won) && (
              <div className="clutch-replay-turn">
                <div className="clutch-replay-face">
                  <HoloCardBack roundLabel="CLUTCH" width={110} />
                </div>
                <div className="clutch-replay-face clutch-replay-front">
                  <HoloCard symbol="NVDAx" rarity={replayTier.key} mult={`${REPLAY_CARD}×`} subtitle={replayTier.label} metaLeft="Replacement" width={110} />
                </div>
              </div>
            )}
          </div>
          <div>
            <dl className="num mb-3 flex gap-x-4 sm:gap-x-6">
              <div>
                <dt className="text-xs text-[var(--color-accent)]">You</dt>
                <dd className="clutch-replay-score text-4xl text-[var(--color-fg)] sm:text-5xl">
                  <span className={won ? "clutch-replay-score-out" : undefined} aria-hidden={won}>{ORIGINAL_TOTAL}</span>
                  {won && <span className="clutch-replay-score-in">{REPLAY_TOTAL}</span>}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-down)]">Rival</dt>
                <dd className="text-4xl text-[var(--color-fg)] sm:text-5xl">{RIVAL_TOTAL}</dd>
              </div>
            </dl>
            <div className="min-h-[4.5rem] text-sm leading-relaxed text-slate-200" role="status" aria-atomic="true">
              {phase === "ready" && <>Your rival is locked in at 5. Keep the <strong>1×</strong> and the match is theirs. One Clutch left.</>}
              {revealing && <span>Discarding your 1×. Flipping the replacement…</span>}
              {phase === "kept" && <><strong className="block text-white">Your rival takes it.</strong> Final score {ORIGINAL_TOTAL}–{RIVAL_TOTAL}.</>}
              {won && (
                <div className="clutch-replay-result">
                  <strong className="flex items-center gap-1.5 text-base text-[var(--replay-gold)]">
                    <Sparkles size={15} aria-hidden="true" /> Comeback!
                  </strong>
                  <span>5× redraw · <strong>+{REPLAY_CARD - ORIGINAL_CARD} pts</strong>. You win {REPLAY_TOTAL}–{RIVAL_TOTAL}.</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-2 border-t border-white/10 pt-4 min-[420px]:grid-cols-2">
          {finished ? (
            <button ref={reset} type="button" className="button-secondary min-[420px]:col-span-2" onClick={() => setPhase("ready")}>
              <RotateCcw size={16} aria-hidden="true" /> Try again
            </button>
          ) : (
            <>
              <button ref={firstChoice} type="button" className="button-secondary" disabled={revealing} onClick={() => choose("keep")}>Keep 1×</button>
              <button type="button" className="button-primary" aria-disabled={revealing} onClick={() => choose("clutch")}>
                {revealing ? "Revealing…" : "Call Clutch"}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
