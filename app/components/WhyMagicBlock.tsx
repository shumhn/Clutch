import { ArrowUpRight, LockKeyhole, ShieldCheck, Shuffle } from "lucide-react";

const HOUSE_BOT_MATCH = "8LxeuL4eC7G271JABToWeGuGw7i1YACjpcVXz4wQsWQZ";

const matchFlow = [
  {
    stage: "Before round one",
    title: "MagicBlock VRF · Verifiable randomness",
    description: "The Verifiable Random Function supplies one random seed for the match. It determines both players’ cards and backups before the first round. The final draw can be checked against the committed seed.",
    Icon: Shuffle,
    accent: "text-cyan-300",
  },
  {
    stage: "During the duel",
    title: "MagicBlock PER · Private gameplay",
    description: "The Private Ephemeral Rollup builds on ER to run all five rounds while keeping the deck private. Your backup stays sealed until both players lock their Keep or Clutch choices, or the round times out.",
    Icon: LockKeyhole,
    accent: "text-[var(--color-down)]",
  },
  {
    stage: "After round five",
    title: "Solana · Final settlement",
    description: "After round five, the result returns to Solana devnet. The Clutch program checks the cards and redraws against the committed seed, then distributes devnet mock stock tokens by score.",
    Icon: ShieldCheck,
    accent: "text-emerald-300",
  },
];

export default function WhyMagicBlock() {
  return (
    <section id="why-magicblock" aria-labelledby="why-magicblock-title" className="cl-section-anchor border-y border-white/10 py-8 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div>
          <h2 id="why-magicblock-title" className="display text-[clamp(1.35rem,4.2vw,2.5rem)] leading-tight text-[var(--color-fg)]">
            Why MagicBlock?
          </h2>
          <p className="subhead mt-3 max-w-xl text-lg text-slate-300 sm:text-xl">
            MagicBlock makes the blind redraw possible. VRF determines the cards, and the private rollup keeps your replacement a surprise until the decision is locked.
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/magicblock-wordmark.svg" alt="" className="h-6 w-auto sm:h-7" />
      </div>

      <ol className="mt-6 grid border-y border-white/10 sm:mt-8 lg:grid-cols-3 lg:divide-x lg:divide-white/10">
        {matchFlow.map(({ stage, title, description, Icon, accent }) => (
          <li key={stage} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border-b border-white/10 py-5 last:border-b-0 lg:grid-cols-1 lg:gap-y-3 lg:border-b-0 lg:px-6 lg:first:pl-0 lg:last:pr-0">
            <span className={`grid size-10 place-items-center rounded-xl border border-white/10 bg-[var(--color-surface-2)] ${accent}`}>
              <Icon size={19} aria-hidden="true" />
            </span>
            <div>
              <p className={`num text-xs ${accent}`}>{stage}</p>
              <h3 className="subhead mt-1 text-xl font-semibold text-[var(--color-fg)]">{title}</h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--color-muted)]">{description}</p>
            </div>
          </li>
        ))}
      </ol>

      <a
        href={`https://explorer.solana.com/address/${HOUSE_BOT_MATCH}?cluster=devnet`}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--color-accent)] hover:underline"
      >
        View a finished House Bot match on Solana devnet <ArrowUpRight size={16} className="shrink-0" aria-hidden="true" />
      </a>
    </section>
  );
}
