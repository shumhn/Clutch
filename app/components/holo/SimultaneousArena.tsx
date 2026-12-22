"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { clutchAssets } from "@/lib/clutch";
import { completedClutchRedraws, type ClutchRedraw } from "@/lib/clutch-reveal";
import { cardMultiplier, DRAW_BUCKETS, percent } from "@/lib/clutch-odds";
import { tierByMultiplier } from "@/lib/holo-tokens";
import { playClutchSfx, playFlipSfx, playRipSfx, playWinSfx } from "@/lib/sfx";
import { HoloCard } from "./HoloCard";
import { TearableFoilPack } from "./ClutchPack";
import { FOIL_RIP_MS } from "./usePackOpening";
import { ConfettiBurst } from "./ConfettiBurst";
import { ClutchReveal } from "./ClutchReveal";
import { RaritySplash } from "./RaritySplash";

const demoRedrawTable = [
  { multiplier: 0, weight: 10_000 },
  { multiplier: 1, weight: 15_000 },
  { multiplier: 2, weight: 40_000 },
  { multiplier: 3, weight: 30_000 },
  { multiplier: 5, weight: 5_000 },
] as const;

const demoTwoOrHigherChance = percent(demoRedrawTable.reduce(
  (total, { multiplier, weight }) => multiplier >= 2 ? total + weight : total,
  0,
));

function demoRedraw(roll: number) {
  for (const { multiplier, weight } of demoRedrawTable) {
    if (roll < weight) return multiplier;
    roll -= weight;
  }
  throw new RangeError("Card roll is outside the demo redraw table.");
}

function redrawOdds(multiplier: number) {
  const tier = demoRedrawTable.find((tier) => tier.multiplier === multiplier);
  return tier && percent(tier.weight);
}

type DemoMatch = {
  assets: number[];
  baseCards: number[];
  replacements: number[];
  cards: number[];
  round: number;
  phase: "sealed" | "ripping" | "choice" | "swapping" | "done";
  clutchAt: [number, number];
  youSwapped: boolean;
  rivalSwapped: boolean;
};

const sealedMatch = (): DemoMatch => ({
  assets: [0, 1, 2, 3, 4],
  baseCards: Array(10).fill(0),
  replacements: Array(10).fill(0),
  cards: Array(10).fill(0),
  round: 0,
  phase: "sealed",
  clutchAt: [-1, -1],
  youSwapped: false,
  rivalSwapped: false,
});

const createDemoMatch = (): DemoMatch => {
  const assets = [0, 1, 2, 3, 4];
  for (let i = assets.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [assets[i], assets[j]] = [assets[j], assets[i]];
  }
  const baseCards = Array.from({ length: 10 }, () => cardMultiplier(Math.floor(Math.random() * DRAW_BUCKETS), false));
  return {
    ...sealedMatch(),
    assets,
    baseCards,
    replacements: Array.from({ length: 10 }, () => demoRedraw(Math.floor(Math.random() * DRAW_BUCKETS))),
    cards: [...baseCards],
  };
};

/** Interactive zero-wallet side-by-side live demo with Web Audio SFX & live lead meter. */
export function DemoBattle() {
  const [match, setMatch] = useState<DemoMatch>(sealedMatch);
  const transition = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(transition.current), []);
  const [sfx, setSfx] = useState(true);
  const [redraws, setRedraws] = useState<ClutchRedraw[]>([]);
  const [confetti, setConfetti] = useState(0);
  const [confettiTone, setConfettiTone] = useState<"win" | "rare" | "clutch">("win");
  const [splashKey, setSplashKey] = useState<string | null>(null);
  const [dismissedSplash, setDismissedSplash] = useState<string | null>(null);

  const isDone = match.phase === "done";
  const roundIdx = Math.min(match.round, 4);
  const asset = clutchAssets[match.assets[roundIdx]];

  const revealedRounds =
    match.phase === "choice" || match.phase === "swapping"
      ? match.round + 1
      : match.phase === "done"
        ? 5
        : match.round;

  let youTotal = 0;
  let rivalTotal = 0;
  for (let i = 0; i < revealedRounds; i++) {
    youTotal += match.cards[i * 2];
    rivalTotal += match.cards[i * 2 + 1];
  }

  const totalPool = youTotal + rivalTotal;
  const youPct = totalPool === 0 ? 50 : Math.round((youTotal / totalPool) * 100);
  const rivalPct = 100 - youPct;

  const myCard = match.cards[roundIdx * 2];
  const rivalCard = match.cards[roundIdx * 2 + 1];
  const myTier = tierByMultiplier(myCard);
  const rivalTier = tierByMultiplier(rivalCard);
  const myUsed = match.clutchAt[0] !== -1;
  const rivalUsed = match.clutchAt[1] !== -1;

  useEffect(() => {
    if (match.phase === "choice" && myCard >= 5) {
      const k = `demo-${match.round}-${myCard}-${match.youSwapped}`;
      if (k !== dismissedSplash) {
        setSplashKey(k);
        setConfettiTone("rare");
        setConfetti((c) => c + 1);
      }
    }
  }, [match.phase, match.round, myCard, match.youSwapped, dismissedSplash]);

  const ripTogether = () => {
    if (match.phase !== "sealed") return;
    playRipSfx(sfx);
    const current = match.round === 0 ? createDemoMatch() : match;
    setMatch({ ...current, phase: "ripping", youSwapped: false, rivalSwapped: false });
    transition.current = setTimeout(() => {
      const index = current.round * 2;
      playFlipSfx(sfx, current.cards[index] >= 5 || current.cards[index + 1] >= 5);
      setMatch((m) => ({ ...m, phase: "choice" }));
    }, FOIL_RIP_MS);
  };

  const decide = (useClutch: boolean) => {
    if (match.phase !== "choice") return;
    const r = match.round;
    const nextCards = [...match.cards];
    const nextClutch: [number, number] = [...match.clutchAt];
    let youSwapped = false;
    let rivalSwapped = false;

    if (useClutch && nextClutch[0] === -1) {
      nextCards[r * 2] = match.replacements[r * 2];
      nextClutch[0] = r;
      youSwapped = true;
    }

    const botTrailing = rivalTotal < youTotal;
    if (
      nextClutch[1] === -1 &&
      ((nextCards[r * 2 + 1] === 0 && (r >= 1 || Math.random() > 0.45)) ||
        (r === 4 && botTrailing))
    ) {
      nextCards[r * 2 + 1] = match.replacements[r * 2 + 1];
      nextClutch[1] = r;
      rivalSwapped = true;
    }

    if (youSwapped || rivalSwapped) {
      const completed = completedClutchRedraws(
        { ...match, round: r + 1, cards: nextCards, clutchAt: nextClutch },
        r,
      );
      setRedraws(completed);
      playClutchSfx(sfx);
      if (completed.some(({ before, after }) => after > before)) {
        setConfettiTone("clutch");
        setConfetti((c) => c + 1);
      }
      setMatch((m) => ({
        ...m,
        cards: nextCards,
        clutchAt: nextClutch,
        phase: "swapping",
        youSwapped,
        rivalSwapped,
      }));
      transition.current = setTimeout(() => {
        if (r === 4) {
          playWinSfx(sfx);
          setConfettiTone("win");
          setConfetti((c) => c + 1);
          setMatch((m) => ({ ...m, round: 5, phase: "done" }));
        } else {
          setMatch((m) => ({ ...m, round: r + 1, phase: "sealed" }));
        }
      }, 1150);
    } else if (r === 4) {
      playWinSfx(sfx);
      setConfettiTone("win");
      setConfetti((c) => c + 1);
      setMatch((m) => ({ ...m, round: 5, phase: "done" }));
    } else {
      setMatch((m) => ({ ...m, round: r + 1, phase: "sealed" }));
    }
  };

  const replay = () => {
    setSplashKey(null);
    setDismissedSplash(null);
    setRedraws([]);
    setMatch(sealedMatch());
  };

  const winner = youTotal === rivalTotal ? null : youTotal > rivalTotal ? 0 : 1;

  return (
    <section className="mesh overflow-hidden rounded-[28px] border border-white/10 px-5 py-7 sm:px-9 sm:py-10">
      <ConfettiBurst burstKey={confetti} tone={confettiTone} />
      {redraws.length > 0 && (
        <ClutchReveal
          key={`clutch-${redraws[redraws.length - 1].round}`}
          redraws={redraws}
          sfx={sfx}
          labels={["You", "House Bot"]}
        />
      )}

      {splashKey && match.phase === "choice" && (
        <RaritySplash
          rarity={myTier.key}
          symbol={asset.symbol}
          mult={`${myCard}×`}
          onClose={() => {
            setDismissedSplash(splashKey);
            setSplashKey(null);
          }}
        />
      )}

      {/* Top bar with sound toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#22d3ee] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#03151c] shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]">
          <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#03151c]" />
          Interactive demo · no wallet needed
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSfx((v) => !v)}
            aria-label={sfx ? "Mute sound effects" : "Enable sound effects"}
            className="glass inline-flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.12] hover:text-white"
          >
            {sfx ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <Link
            href="/clutch"
            className="glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white/90 hover:bg-white/[0.12]"
          >
            <X size={13} /> Exit
          </Link>
        </div>
      </div>

      {/* Round rail + Live Lead Bar */}
      <div className="mx-auto mt-6 max-w-2xl space-y-4">
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 5 }, (_, i) => {
            const done = i < match.round || isDone;
            const active = !isDone && i === match.round;
            const revealed =
              done ||
              (active && (match.phase === "choice" || match.phase === "swapping"));
            const sym = clutchAssets[match.assets[i]].symbol;
            const clutched = match.clutchAt[0] === i || match.clutchAt[1] === i;
            return (
              <div
                key={i}
                className={`rounded-2xl border px-2 py-2.5 text-center transition-colors ${
                  active
                    ? "border-[#22d3ee]/60 bg-[#22d3ee]/10"
                    : done
                      ? "border-white/10 bg-white/[0.05]"
                      : "border-white/[0.06] bg-white/[0.02]"
                }`}
              >
                <div className="num flex items-center justify-center gap-1 text-[10px] text-[#94a3b8]">
                  <span className={active ? "text-[#22d3ee]" : ""}>R{i + 1}</span>
                  {clutched && (
                    <span className="rounded bg-[#ff6b4a]/25 px-1 text-[8px] font-bold text-[#ff6b4a]">
                      C
                    </span>
                  )}
                </div>
                <div
                  className={`mt-0.5 truncate text-xs font-semibold ${
                    revealed ? "text-white" : "text-[#64748b]"
                  }`}
                >
                  {revealed ? sym : "Sealed"}
                </div>
              </div>
            );
          })}
        </div>

        {/* Live tug-of-war lead meter */}
        <div>
          <div className="num mb-1.5 flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[#22d3ee]">You · {youPct}%</span>
            <span className="text-[#64748b]">
              {youTotal === rivalTotal
                ? "Even"
                : youTotal > rivalTotal
                  ? `You lead by +${youTotal - rivalTotal}`
                  : `Bot leads by +${rivalTotal - youTotal}`}
            </span>
            <span className="text-[#ff6b4a]">Bot · {rivalPct}%</span>
          </div>
          <div className="cl-lead-track flex">
            <div className="cl-lead-you" style={{ width: `${youPct}%` }} />
            <div className="cl-lead-rival" style={{ width: `${rivalPct}%` }} />
          </div>
        </div>
      </div>

      {/* Headline */}
      <div className="mt-6 text-center">
        <h1 className="display text-[28px] text-white sm:text-[42px]">
          {isDone
            ? winner === 0
              ? "Victory"
              : winner === 1
                ? "Bot won"
                : "Dead heat"
            : match.phase === "sealed"
              ? `Round ${roundIdx + 1}`
              : match.phase === "ripping"
                ? "Opening"
                : match.phase === "swapping"
                  ? "Clutch"
                  : "Keep or Clutch"}
        </h1>
        <p className="subhead mt-2 text-lg text-white/85">
          {isDone
            ? "Ready to play a match on Solana devnet?"
            : match.phase === "sealed"
              ? "Crack both packs together on one screen."
              : `${asset.symbol} · compare side by side.`}
        </p>
      </div>

      {/* Side-by-side 2-player stage */}
      {!isDone ? (
        <div className="mx-auto mt-7 grid max-w-[900px] grid-cols-1 items-stretch gap-4 sm:grid-cols-[1fr_auto_1fr] sm:gap-5">
          {/* YOU */}
          <div className="cl-lane-you flex flex-col items-center p-5 sm:p-6">
            <div className="flex w-full items-center justify-between gap-2">
              <span className="num rounded-full bg-[#22d3ee] px-2.5 py-0.5 text-[11px] font-bold text-[#03151c]">
                YOU
              </span>
              <span className="num text-[10px] font-semibold text-[#94a3b8]">
                {myUsed ? "CLUTCH SPENT" : "1 CLUTCH"}
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span
                key={`yt-${youTotal}`}
                className="score-pop num text-4xl font-semibold text-white"
              >
                {youTotal}
              </span>
              <span className="num text-xs text-[#64748b]">pts</span>
            </div>

            <div className="mt-4 flex flex-1 flex-col items-center justify-center py-2">
              {match.phase === "sealed" || match.phase === "ripping" ? (
                <TearableFoilPack
                  side="you"
                  roundLabel={`ROUND ${roundIdx + 1}`}
                  interactive={match.phase === "sealed"}
                  ripping={match.phase === "ripping"}
                  onRip={ripTogether}
                />
              ) : (
                <div
                  key={`yc-${roundIdx}-${match.youSwapped}`}
                  className={`relative ${match.youSwapped ? "clutch-swap" : "flipin"}`}
                >
                  {match.youSwapped && (
                    <span className="num absolute -top-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#22d3ee] px-2.5 py-0.5 text-[10px] font-bold text-[#03151c] shadow">
                      CLUTCH REDRAW
                    </span>
                  )}
                  <HoloCard
                    symbol={asset.symbol}
                    rarity={myTier.key}
                    mult={`${myCard}×`}
                    subtitle={myTier.label}
                    metaLeft={`Round ${roundIdx + 1}`}
                    metaRight={match.youSwapped ? redrawOdds(myCard) : myTier.odds}
                    tilt={0.28 + roundIdx * 0.1}
                    width={212}
                  />
                </div>
              )}
            </div>
          </div>

          {/* CENTER VS */}
          <div className="relative flex items-center justify-center py-1 sm:flex-col sm:py-6">
            <div
              aria-hidden="true"
              className="hidden h-full w-px sm:block"
              style={{
                background:
                  "linear-gradient(180deg, transparent, rgba(34,211,238,0.4) 30%, rgba(255,107,74,0.4) 70%, transparent)",
              }}
            />
            <span className="cl-vs-badge num rounded-full px-3 py-1 text-xs font-bold text-white sm:absolute">
              VS
            </span>
          </div>

          {/* HOUSE BOT */}
          <div className="cl-lane-rival flex flex-col items-center p-5 sm:p-6">
            <div className="flex w-full items-center justify-between gap-2">
              <span className="num inline-flex items-center gap-1 rounded-full bg-[#ff6b4a] px-2.5 py-0.5 text-[11px] font-bold text-[#1a0702]">
                <Bot size={12} /> BOT
              </span>
              <span className="num text-[10px] font-semibold text-[#94a3b8]">
                {rivalUsed ? "CLUTCH SPENT" : "1 CLUTCH"}
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span
                key={`rt-${rivalTotal}`}
                className="score-pop num text-4xl font-semibold text-white"
              >
                {rivalTotal}
              </span>
              <span className="num text-xs text-[#64748b]">pts</span>
            </div>

            <div className="mt-4 flex flex-1 flex-col items-center justify-center py-2">
              {match.phase === "sealed" || match.phase === "ripping" ? (
                <TearableFoilPack
                  side="rival"
                  roundLabel={`ROUND ${roundIdx + 1}`}
                  ready={match.phase === "sealed"}
                  ripping={match.phase === "ripping"}
                />
              ) : (
                <div
                  key={`rc-${roundIdx}-${match.rivalSwapped}`}
                  className={`relative ${match.rivalSwapped ? "clutch-swap" : "flipin"}`}
                  style={{ animationDelay: match.rivalSwapped ? "0ms" : "90ms" }}
                >
                  {match.rivalSwapped && (
                    <span className="num absolute -top-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#ff6b4a] px-2.5 py-0.5 text-[10px] font-bold text-[#1a0702] shadow">
                      BOT CLUTCHED
                    </span>
                  )}
                  <HoloCard
                    symbol={asset.symbol}
                    rarity={rivalTier.key}
                    mult={`${rivalCard}×`}
                    subtitle={rivalTier.label}
                    metaLeft={`Round ${roundIdx + 1}`}
                    metaRight={match.rivalSwapped ? redrawOdds(rivalCard) : rivalTier.odds}
                    tilt={0.62 - roundIdx * 0.08}
                    width={212}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="surface mx-auto mt-8 max-w-xl p-8 text-center">
          <span className="glass mx-auto grid h-12 w-12 place-items-center rounded-full text-[#22d3ee]">
            <Trophy size={22} />
          </span>
          <div className="num my-4 text-6xl font-semibold">
            <span className="text-[#22d3ee]">{youTotal}</span>
            <span className="mx-3 text-[#64748b]">:</span>
            <span className="text-[#ff6b4a]">{rivalTotal}</span>
          </div>
          <div className="mx-auto mt-5 max-w-sm border-t border-white/[0.08] text-left">
            {Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="num grid grid-cols-3 border-b border-white/[0.08] py-2.5 text-xs last:border-b-0"
              >
                <span className="text-[#94a3b8]">
                  {clutchAssets[match.assets[i]].symbol}
                </span>
                <span className="text-center font-medium text-white">
                  {match.cards[i * 2]}× : {match.cards[i * 2 + 1]}×
                </span>
                <span className="text-right text-[#ff6b4a]">
                  {match.clutchAt[0] === i || match.clutchAt[1] === i
                    ? "Clutch"
                    : ""}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={replay} className="button-secondary">
              <RotateCcw size={15} /> Play again
            </button>
            <Link href="/clutch" className="button-primary">
              Back to Arena <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      )}

      {!isDone && (
        <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-3">
          {match.phase === "sealed" && (
            <button
              type="button"
              onClick={ripTogether}
              className="button-primary h-12 px-7"
            >
              <Sparkles size={16} /> Rip both packs
            </button>
          )}
          {match.phase === "choice" && (
            <div className="grid w-full grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => decide(false)}
                className="cl-btn-keep"
              >
                <span className="text-[15px] font-bold">
                  Keep {myCard}×
                </span>
                <span className="num text-[11px] opacity-70">Next round</span>
              </button>
              <button
                type="button"
                disabled={myUsed}
                onClick={() => decide(true)}
                className="cl-btn-clutch"
              >
                <span className="inline-flex items-center gap-1.5 text-[15px] font-bold">
                  <RotateCcw size={14} />
                  {myUsed ? "Spent" : "Clutch"}
                </span>
                <span className="num text-[11px] opacity-75">
                  {myUsed ? "One per match" : `${demoTwoOrHigherChance} chance of 2×+`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
