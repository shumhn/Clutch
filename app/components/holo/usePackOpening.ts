"use client";

import { useLayoutEffect, useRef, useState } from "react";

export const FOIL_RIP_MS = 500;

export function usePackOpening(
  roundKey: string | null,
  confirmed: boolean,
  youTorn: boolean,
  rivalTorn: boolean,
) {
  const started = useRef<{
    key: string;
    you: number | null;
    rival: number | null;
  } | null>(null);
  const [revealedRound, setRevealedRound] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!roundKey) {
      started.current = null;
      return;
    }

    if (started.current?.key !== roundKey) {
      started.current = { key: roundKey, you: null, rival: null };
      // A refreshed or spectating client can enter an already revealed round.
      if (confirmed) {
        setRevealedRound(roundKey);
        return;
      }
    }

    const opening = started.current;
    const time = performance.now();
    opening.you = youTorn || confirmed ? opening.you ?? time : null;
    opening.rival = rivalTorn || confirmed ? opening.rival ?? time : null;

    if (!confirmed) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const remaining = Math.max(opening.you ?? time, opening.rival ?? time) + FOIL_RIP_MS - time;
    if (reduceMotion || remaining <= 0) {
      setRevealedRound(roundKey);
      return;
    }

    const timer = window.setTimeout(() => setRevealedRound(roundKey), remaining);
    return () => window.clearTimeout(timer);
  }, [roundKey, confirmed, youTorn, rivalTorn]);

  const showCards = !!roundKey && confirmed && revealedRound === roundKey;
  return {
    showCards,
    youRipping: !showCards && (youTorn || confirmed),
    rivalRipping: !showCards && (rivalTorn || confirmed),
  };
}
