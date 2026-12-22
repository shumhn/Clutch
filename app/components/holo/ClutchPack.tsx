"use client";

import { useRef, useState } from "react";

/** 3D mouse-tracking foil pack wrapper with glossy diagonal glare. */
export function TiltPack({
  src,
  alt,
  accent,
  widthClass,
}: {
  src: string;
  alt: string;
  accent: string;
  widthClass: string;
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 30, hover: false });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setTilt({
      rx: (0.5 - py) * 18,
      ry: (px - 0.5) * 20,
      gx: px * 100,
      gy: py * 100,
      hover: true,
    });
  };

  const onLeave = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 30, hover: false });

  return (
    <div
      className={`cl-tilt-wrap relative ${widthClass}`}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div
        className="cl-tilt-inner relative"
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.hover ? 1.05 : 1})`,
        }}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="h-auto w-full select-none"
          style={{
            filter: `drop-shadow(0 24px 36px ${accent}) drop-shadow(0 12px 24px rgba(0,0,0,0.65))`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[8px] transition-opacity duration-200"
          style={{
            opacity: tilt.hover ? 0.55 : 0,
            background: `radial-gradient(circle 140px at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.65), transparent 65%)`,
            mixBlendMode: "overlay",
          }}
        />
      </div>
    </div>
  );
}

/**
 * Original Clutch Hero Stage: Glacier Cyan (YOU) vs Flame Coral (RIVAL)
 * floating cleanly with studio spotlights and grounded shadows — no outer box.
 */
export function ClutchHeroStage({
  rivalLabel = "Rival",
}: {
  rivalLabel?: string;
}) {
  return (
    <div className="relative flex flex-col items-center justify-center py-2 sm:py-4">
      {/* Ambient studio dual spotlights behind both packs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-4 top-2 bottom-4"
        style={{
          background:
            "radial-gradient(240px 260px at 25% 48%, rgba(34, 211, 238, 0.2), transparent 72%), radial-gradient(240px 260px at 75% 48%, rgba(255, 107, 74, 0.2), transparent 72%)",
        }}
      />

      <div className="relative grid w-full max-w-[520px] grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
        <div className="flex flex-col items-center">
          <div className="float-left relative z-10">
            <TiltPack
              src="/clutch-art/clutch-pack-blue.png"
              alt="Your sealed Clutch pack"
              accent="rgba(34, 211, 238, 0.34)"
              widthClass="w-[min(38vw,144px)] sm:w-[196px] lg:w-[208px]"
            />
          </div>
          <div
            aria-hidden="true"
            className="mt-3 h-3 w-[72%] rounded-full bg-[#22d3ee]/20 blur-md"
          />
          <span className="num mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#22d3ee] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#03151c] shadow-[0_0_22px_-4px_rgba(34,211,238,0.65)]">
            You
          </span>
        </div>

        <div className="relative flex flex-col items-center justify-center self-stretch py-6">
          <div
            aria-hidden="true"
            className="h-full w-px"
            style={{
              background:
                "linear-gradient(180deg, transparent, rgba(34,211,238,0.45) 30%, rgba(255,107,74,0.45) 70%, transparent)",
            }}
          />
          <span className="cl-vs-badge num absolute flex h-10 w-10 items-center justify-center rounded-full text-[11px] font-bold tracking-wider text-white sm:h-11 sm:w-11">
            VS
          </span>
        </div>

        <div className="flex flex-col items-center">
          <div className="float-right relative z-10">
            <TiltPack
              src="/clutch-art/clutch-pack-coral.png"
              alt={`${rivalLabel} sealed Clutch pack`}
              accent="rgba(255, 107, 74, 0.34)"
              widthClass="w-[min(38vw,144px)] sm:w-[196px] lg:w-[208px]"
            />
          </div>
          <div
            aria-hidden="true"
            className="mt-3 h-3 w-[72%] rounded-full bg-[#ff6b4a]/20 blur-md"
          />
          <span className="num mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#ff6b4a] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#1a0702] shadow-[0_0_22px_-4px_rgba(255,107,74,0.65)]">
            {rivalLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive physical foil booster pack tear control!
 * Used side-by-side inside the live battle arena so BOTH players open on the SAME screen.
 */
export function TearableFoilPack({
  side,
  roundLabel,
  busy = false,
  ready = false,
  ripping = false,
  interactive = false,
  onRip,
}: {
  side: "you" | "rival";
  roundLabel: string;
  busy?: boolean;
  ready?: boolean;
  ripping?: boolean;
  interactive?: boolean;
  onRip?: () => void;
}) {
  const [tear, setTear] = useState(0);
  const drag = useRef<{ max: number } | null>(null);
  const isYou = side === "you";
  const src = isYou
    ? "/clutch-art/clutch-pack-blue.png"
    : "/clutch-art/clutch-pack-coral.png";
  const accentHex = isYou ? "#22d3ee" : "#ff6b4a";
  const accentGlow = isYou
    ? "rgba(34, 211, 238, 0.28)"
    : "rgba(255, 107, 74, 0.28)";
  const off = !interactive || busy || ready || ripping;

  const at = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left - 14) / (r.width - 28)));
  };

  const trigger = () => {
    drag.current = null;
    setTear(0);
    if (!off && onRip) onRip();
  };

  const shown = busy || ripping ? 1 : tear;

  return (
    <div className="relative flex flex-col items-center">
      <div
        className={`relative w-[166px] sm:w-[214px] ${
          ripping ? "pack-tear-shake" : busy ? "pack-shake" : ready ? "" : "bob"
        }`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-4 rounded-full blur-2xl ${
            ready || ripping ? "pulse-ring" : "opacity-60"
          }`}
          style={{
            background: `radial-gradient(circle, ${accentGlow}, transparent 70%)`,
          }}
        />

        <div className="relative overflow-visible">
          <img
            src={src}
            alt={`${isYou ? "Your" : "Opponent"} ${ripping ? "torn" : "sealed"} pack`}
            draggable={false}
            className="h-auto w-full select-none transition-transform duration-300"
            style={{
              filter: "drop-shadow(0 22px 34px rgba(0,0,0,0.65))",
              clipPath: ripping ? "inset(16% 0 0 0)" : undefined,
            }}
          />

          {ripping && (
            <img
              src={src}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="cap-rip pointer-events-none absolute inset-0 h-auto w-full select-none"
              style={{ clipPath: "inset(0 0 84% 0)" }}
            />
          )}

          <span className="num pointer-events-none absolute left-1/2 top-[19%] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#070b12]/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white backdrop-blur">
            {roundLabel}
          </span>

          {interactive && !ready && !ripping && (
            <button
              type="button"
              disabled={off}
              aria-label={`Drag across the top seal or click to rip ${roundLabel}`}
              className="absolute -inset-x-3 top-[6%] z-20 h-14 cursor-ew-resize touch-none disabled:cursor-default"
              onPointerDown={(e) => {
                if (off) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { max: at(e) * 0.25 };
                setTear(drag.current.max);
              }}
              onPointerMove={(e) => {
                if (!drag.current || off) return;
                drag.current.max = Math.max(drag.current.max, at(e));
                setTear(drag.current.max);
                if (drag.current.max > 0.82) trigger();
              }}
              onPointerUp={() => {
                const m = drag.current?.max;
                if (m === undefined) return;
                if (m < 0.35) trigger();
                else {
                  drag.current = null;
                  setTear(0);
                }
              }}
              onPointerCancel={() => {
                drag.current = null;
                setTear(0);
              }}
              onClick={(e) => e.detail === 0 && trigger()}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-3 top-7 border-t-2 border-dashed border-[#22d3ee]"
              />
              <span
                aria-hidden="true"
                className="absolute left-3 top-[26px] h-1.5 rounded-full bg-[#22d3ee] shadow-[0_0_14px_#22d3ee]"
                style={{ width: `calc((100% - 24px) * ${shown})` }}
              />
              <span
                aria-hidden="true"
                className="absolute top-[12px] -ml-[17px] flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#22d3ee] text-base font-black text-[#03151c] shadow-lg"
                style={{
                  left: `calc(14px + (100% - 28px) * ${shown})`,
                }}
              >
                ›
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="num mt-3 text-[11px] font-medium">
        {ready ? (
          <span style={{ color: accentHex }}>
            {isYou ? "Torn & locked" : "Ready to flip"}
          </span>
        ) : ripping ? (
          <span className="text-[#94a3b8]">Seal torn</span>
        ) : interactive ? (
          <span className="text-[#94a3b8]">Drag seal or tap to rip</span>
        ) : (
          <span className="text-[#64748b]">Waiting to rip…</span>
        )}
      </div>
    </div>
  );
}
