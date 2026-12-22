"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight } from "lucide-react";
import { clutchAssets } from "@/lib/clutch";
import type { ClutchRedraw } from "@/lib/clutch-reveal";
import { tierByMultiplier } from "@/lib/holo-tokens";
import { playFlipSfx } from "@/lib/sfx";
import { HoloCard, HoloCardBack } from "./HoloCard";
import "./clutch-reveal.css";

const REVEAL_MS = 3_650;
const FLIP_MS = 760;

function RedrawCard({ symbol, multiplier, original }: {
  symbol: string;
  multiplier: number;
  original?: boolean;
}) {
  const tier = tierByMultiplier(multiplier);
  return (
    <div className={`clutch-redraw-card ${original ? "clutch-redraw-original" : ""}`}>
      {original ? (
        <div className="clutch-redraw-face">
          <HoloCard symbol={symbol} rarity={tier.key} mult={`${multiplier}×`} subtitle={tier.label} width={144} />
        </div>
      ) : (
        <div className="clutch-redraw-spinner">
          <div className="clutch-redraw-face clutch-redraw-back">
            <HoloCardBack roundLabel="CLUTCH" width={144} />
          </div>
          <div className="clutch-redraw-face clutch-redraw-front">
            <HoloCard symbol={symbol} rarity={tier.key} mult={`${multiplier}×`} subtitle={tier.label} width={144} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Presents confirmed redraws while the match continues independently. */
export function ClutchReveal({
  redraws,
  labels,
  sfx,
}: {
  redraws: readonly ClutchRedraw[];
  labels: readonly [string, string];
  sfx: boolean;
}) {
  const [visible, setVisible] = useState(true);
  const stage = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const big = redraws.some(({ before, after }) => after >= 5 && after > before);
  const hasRedraws = redraws.length > 0;

  useEffect(() => {
    const dialog = stage.current;
    if (!visible || !dialog) return;
    if (!dialog.open) dialog.showModal();
    const exit = window.setTimeout(() => setVisible(false), REVEAL_MS);
    return () => {
      window.clearTimeout(exit);
      if (dialog.open) dialog.close();
    };
  }, [visible]);

  const soundEnabled = useRef(sfx);
  useEffect(() => { soundEnabled.current = sfx; }, [sfx]);
  useEffect(() => {
    if (!visible || !hasRedraws) return;
    const cue = window.setTimeout(() => playFlipSfx(soundEnabled.current, big), FLIP_MS);
    return () => window.clearTimeout(cue);
  }, [visible, hasRedraws, big]);

  if (!visible || !hasRedraws || typeof document === "undefined") return null;

  return createPortal(
    <dialog
      ref={stage}
      aria-labelledby={titleId}
      className="clutch-redraw"
      data-rare={big}
      data-dual={redraws.length > 1}
      onCancel={(event) => { event.preventDefault(); setVisible(false); }}
    >
      <div className="clutch-redraw-stage">
        <header className="clutch-redraw-header">
          <p className="clutch-redraw-round num">
            {redraws.every(({ round }) => round === redraws[0].round)
              ? `Round ${redraws[0].round} · Redraw`
              : "Round redraws"}
          </p>
          <h2 id={titleId} className="display">
            {redraws.length === 1 ? `${labels[redraws[0].seat]} called Clutch` : "Both called Clutch"}
          </h2>
        </header>

        <div className="clutch-redraw-duels">
          {redraws.map(({ seat, round, asset, before, after }) => {
            const delta = after - before;
            const symbol = clutchAssets[asset]?.symbol ?? "NVDAx";
            const resultText = delta > 0 ? `+${delta} pts` : delta < 0 ? `${delta} pts` : "No change";
            const highlight = after >= 5 && delta > 0;
            const resultTitle = highlight ? "Big pull" : delta > 0 ? "Upgrade" : delta < 0 ? "Downgrade" : "Same value";
            return (
              <div
                key={`${round}-${seat}`}
                className="clutch-redraw-duel"
                data-result={delta > 0 ? "up" : delta < 0 ? "down" : "even"}
                data-rarity={highlight ? "rare" : undefined}
              >
                <p className="clutch-redraw-player">
                  {redraws.length > 1 && <strong>{labels[seat]} · </strong>}
                  <span className="num">{symbol} · R{round}</span>
                </p>
                <div className="clutch-redraw-pair" aria-hidden="true">
                  <div>
                    <RedrawCard symbol={symbol} multiplier={before} original />
                    <p className="clutch-redraw-label num">Discarded</p>
                  </div>
                  <ArrowRight className="clutch-redraw-arrow" size={22} />
                  <div>
                    <RedrawCard symbol={symbol} multiplier={after} />
                    <p className="clutch-redraw-label clutch-redraw-replacement num">Replacement</p>
                  </div>
                </div>
                <p className="clutch-redraw-result" aria-hidden="true">
                  <span className="num">{before}× → {after}×</span>
                  <strong>{resultTitle} · {resultText}</strong>
                </p>
                <p className="sr-only">
                  {labels[seat]}, round {round}. Original {before} times, replacement {after} times. {resultText}.
                </p>
              </div>
            );
          })}
        </div>

        <button type="button" className="clutch-redraw-continue" onClick={() => setVisible(false)}>
          Continue <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
