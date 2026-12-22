"use client";

import { useId, type CSSProperties } from "react";
import {
  CARD_ART as A,
  FINISH,
  SPARKLES,
  TIERS,
  getStockLook,
  type StockSymbol,
  type TierKey,
} from "@/lib/holo-tokens";
import { Scaled } from "./Scaled";

export function ClutchLogoMark({ size = 32 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  const gradL = `cl-card-l-${id}`;
  const gradR = `cl-card-r-${id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id={gradL} x1="4" y1="4" x2="18" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22D3EE" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id={gradR} x1="16" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF8A65" />
          <stop offset="1" stopColor="#FF5232" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill="#0E1520" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="9.25" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <path d="M14.7 6 6.8 16l7.9 10v-5.3L10.8 16l3.9-4.7V6Z" fill={`url(#${gradL})`} />
      <path d="M17.3 6v5.3l3.9 4.7-3.9 4.7V26l7.9-10-7.9-10Z" fill={`url(#${gradR})`} />
      <circle cx="16" cy="16" r="1.7" fill="#FFFFFF" />
    </svg>
  );
}

function StockBrandBadge({
  symbol,
  size,
  flat,
  style,
}: {
  symbol: StockSymbol | string;
  size: number;
  flat?: boolean;
  style: CSSProperties;
}) {
  const c = getStockLook(symbol).card;
  const id = useId().replace(/\W/g, "");
  const [x1, y1, x2, y2] = c.line;
  return (
    <svg
      aria-hidden="true"
      className="absolute overflow-visible"
      width={size}
      height={size}
      viewBox="-1.5 -1.5 27 28"
      style={style}
    >
      <defs>
        <linearGradient id={`cf-${id}`} x1={x1} y1={y1} x2={x2} y2={y2}>
          {c.face.map((color, i) => (
            <stop
              key={i}
              offset={[0, 0.28, 0.62, 1][i]}
              stopColor={color}
            />
          ))}
        </linearGradient>
        <linearGradient id={`cg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.46" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.56" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {!flat &&
        [6, 5, 4, 3, 2, 1].map((i) => (
          <path
            key={i}
            d={c.logo}
            fill={c.extrude[i > 3 ? 0 : 1]}
            transform={`translate(0 ${i * 0.13})`}
          />
        ))}
      <path d={c.logo} fill={`url(#cf-${id})`} />
      {!flat && (
        <>
          <path d={c.logo} fill={`url(#cg-${id})`} />
          <path
            d={c.logo}
            fill="none"
            stroke={c.rim}
            strokeOpacity="0.7"
            strokeWidth="0.09"
          />
        </>
      )}
    </svg>
  );
}

const fade = (stops: string): CSSProperties => ({
  maskImage: stops,
  WebkitMaskImage: stops,
});

export const Gem = ({ fill, size = 14 }: { fill: string; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 14 14">
    <path
      d="M7 0 L14 7 L7 14 L0 7 Z"
      fill={fill}
      stroke="#0D0B14"
      strokeWidth="1"
    />
  </svg>
);

/** Face-down sealed Clutch card — bright metallic foil finish colored by player lane. */
export function HoloCardBack({
  roundLabel = "ROUND 01",
  side = "you",
  width = 240,
}: {
  roundLabel?: string;
  side?: "you" | "rival";
  rarity?: TierKey;
  tease?: boolean;
  width?: number;
}) {
  const isYou = side === "you";
  const frameGrad = isYou
    ? "linear-gradient(150deg, #93C5FD 0%, #2563EB 45%, #1E40AF 100%)"
    : "linear-gradient(150deg, #FDA4AF 0%, #F43F5E 45%, #BE123C 100%)";
  const innerBg = isYou
    ? "radial-gradient(circle 220px at 50% 35%, #3B82F6 0%, #1D4ED8 54%, #1E3A8A 100%)"
    : "radial-gradient(circle 220px at 50% 35%, #FB7185 0%, #E11D48 54%, #9F1239 100%)";
  const shadow = isYou
    ? "0 24px 50px -18px rgba(37,99,235,0.48), 0 8px 20px -8px rgba(15,23,42,0.18)"
    : "0 24px 50px -18px rgba(244,63,94,0.48), 0 8px 20px -8px rgba(15,23,42,0.18)";

  return (
    <Scaled w={A.w} h={A.h} width={width}>
      <div
        className="relative h-[408px] w-[286px] rounded-[20px] p-[6px]"
        style={{ background: frameGrad, boxShadow: shadow }}
      >
        <div
          className="relative flex h-full flex-col justify-between overflow-hidden rounded-[15px] p-5 text-white"
          style={{ background: innerBg }}
        >
          {/* Metallic sheen sweep */}
          <div
            className="foil-sweep pointer-events-none absolute -inset-y-8 left-0 w-24 opacity-30"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(255,255,255,0.75), transparent)",
            }}
          />
          {/* Fine pearl dot pattern */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.22]"
            style={{
              backgroundImage:
                "radial-gradient(circle, rgba(255,255,255,0.8) 0.7px, transparent 1.1px)",
              backgroundSize: "11px 11px",
              ...fade("radial-gradient(circle at 50% 42%, #000 10%, transparent 72%)"),
            }}
          />
          <div className="pointer-events-none absolute inset-[10px] rounded-[10px] border border-white/25" />

          <div className="num relative z-10 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-white/90">
            <span>{roundLabel}</span>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[9px] backdrop-blur-sm">
              SEALED
            </span>
          </div>

          <div className="relative z-10 flex flex-col items-center justify-center gap-4">
            <div className="flex h-[112px] w-[112px] items-center justify-center rounded-full border border-white/35 bg-white/15 shadow-[inset_0_2px_10px_rgba(255,255,255,0.3)] backdrop-blur-sm">
              <svg
                aria-hidden="true"
                width="54"
                height="54"
                viewBox="0 0 32 32"
                fill="none"
              >
                <path d="M15.2 4 6.5 15h4.2l4.5-5.6V4Z" fill="#FFFFFF" />
                <path d="M16.8 4v5.4l4.5 5.6h4.2L16.8 4Z" fill="rgba(255,255,255,0.85)" />
                <path d="M15.2 28v-5.4L10.7 17H6.5L15.2 28Z" fill="rgba(255,255,255,0.8)" />
                <path d="M16.8 28 25.5 17h-4.2l-4.5 5.6V28Z" fill="#FFFFFF" />
              </svg>
            </div>
            <span className="text-[28px] font-extrabold tracking-[-0.04em] text-white drop-shadow-sm">
              CLUTCH
            </span>
          </div>

          <div className="num relative z-10 border-t border-white/20 pt-3 text-center text-[9px] font-semibold uppercase tracking-[0.18em] text-white/80">
            {isYou ? "YOUR PACK · VRF SEALED" : "RIVAL PACK · VRF SEALED"}
          </div>
        </div>
      </div>
    </Scaled>
  );
}

/** Face-up Clutch holo card with stockx foil, rays, sparkles, and per-rarity edge. */
export function HoloCard({
  symbol,
  rarity,
  mult,
  subtitle,
  metaLeft,
  metaRight,
  tilt = 0.35,
  width = 286,
  badge,
}: {
  symbol: StockSymbol | string;
  rarity: TierKey;
  mult: string;
  subtitle: string;
  metaLeft?: string;
  metaRight?: string;
  tilt?: number;
  width?: number;
  badge?: string;
}) {
  const f = FINISH[rarity];
  const t = TIERS[rarity];
  const look = getStockLook(symbol);
  const c = look.card;
  const gold = rarity === "grail";
  const dust = rarity === "dust";
  const ink = gold ? "#FFD84D" : "#FFFFFF";
  const at = `${A.cx}px ${A.cy}px`;
  const streaks = A.streaks
    .map(
      ([p, tone, a]) =>
        `${tone === "white" ? "#ffffff" : look.glow}${a} ${p * 100}%`,
    )
    .join(", ");
  const sheen = 22 + Math.round((tilt - 0.35) * 40);

  return (
    <Scaled w={A.w} h={A.h} width={width}>
      <div
        className="relative h-[408px] w-[286px] rounded-[18px] p-2"
        style={{
          background: `linear-gradient(135deg, ${f.edge.join(", ")})`,
          boxShadow: `${f.glow ? `0 18px 40px -12px ${t.color}66, ` : ""}0 20px 44px -18px rgba(15,23,42,0.28)`,
        }}
      >
        <div
          className="relative h-full overflow-hidden rounded-[11px]"
          style={{
            background: c.panel,
            color: "#F2EFFA",
            boxShadow: gold ? "inset 0 0 0 1.5px #FFD84DBB" : undefined,
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              filter: dust
                ? "grayscale(1) brightness(0.76) contrast(0.92)"
                : f.saturation < 1
                  ? `saturate(${f.saturation})`
                  : undefined,
            }}
          >
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(circle 243px at 50% 40%, ${c.bg[0]} 0%, ${c.bg[1]} 42%, ${c.bg[2]} 75%, ${c.bg[3]} 100%)`,
              }}
            />
            <StockBrandBadge
              symbol={look.symbol}
              size={A.mark.size}
              flat
              style={{
                left: A.mark.x,
                top: c.mark.y,
                opacity: c.mark.alpha,
                filter: "saturate(0.6) brightness(1.7)",
                ...fade("linear-gradient(180deg, #000 12%, transparent 62%)"),
              }}
            />
            {f.rays && (
              <div
                className="absolute inset-0"
                style={{
                  background: `radial-gradient(circle at ${at}, #ffd84d88 0, #ffd84d22 28%, transparent 55%), repeating-conic-gradient(from 0deg at ${at}, #ffe98a40 0 5deg, transparent 5deg 15deg)`,
                  ...fade(`radial-gradient(circle at ${at}, #000 20%, transparent 68%)`),
                }}
              />
            )}
            <div
              className="absolute inset-0 mix-blend-screen"
              style={{ background: `linear-gradient(118deg, ${streaks})` }}
            />
            <div
              className="absolute inset-0 opacity-50"
              style={{
                background:
                  "radial-gradient(circle, #ffffff55 0 0.5px, transparent 0.9px) 0 0 / 7px 7px",
                ...fade("linear-gradient(180deg, #000, transparent 55%, #000)"),
              }}
            />
            {[103, 131].map((r, i) => (
              <div
                key={r}
                className="absolute rounded-full border"
                style={{
                  left: A.cx - r,
                  top: A.cy - r,
                  width: r * 2,
                  height: r * 2,
                  borderColor: c.soft,
                  opacity: i ? 0.13 : 0.28,
                }}
              />
            ))}
            <div
              className="absolute left-[45px] top-[228px] h-[26px] w-[180px] rounded-full blur-[3px]"
              style={{
                background: `radial-gradient(closest-side, ${look.glow}cc, ${look.glow}00)`,
              }}
            />
            <StockBrandBadge
              symbol={look.symbol}
              size={c.size}
              style={{
                left: A.cx - c.size / 2,
                top: A.cy - c.size / 2,
                filter: `drop-shadow(0 0 22px ${look.glow}99) drop-shadow(0 10px 10px #0008)`,
              }}
            />
          </div>

          {f.holo > 0 && (
            <>
              <div
                className="pointer-events-none absolute inset-0 mix-blend-color-dodge"
                style={{
                  background: `linear-gradient(125deg, ${A.holo.map(([p, color]) => `${color} ${p * 100}%`).join(", ")})`,
                  opacity: f.holo * 0.36,
                }}
              />
              <div
                className="pointer-events-none absolute inset-0 mix-blend-overlay"
                style={{
                  background: `linear-gradient(121deg, #fff0 ${sheen}%, #ffffffaa ${sheen + 9}%, #fff0 ${sheen + 20}%)`,
                  opacity: f.holo,
                }}
              />
            </>
          )}
          {f.sparkle &&
            SPARKLES.map((p, i) => (
              <svg
                key={i}
                aria-hidden="true"
                className="tw absolute"
                width={p.r * 2}
                height={p.r * 2}
                viewBox="0 0 20 20"
                style={{
                  left: p.x - p.r,
                  top: p.y - p.r,
                  animationDuration: `${1.6 + (i % 4) * 0.5}s`,
                  animationDelay: `${-i * 0.45}s`,
                }}
              >
                <path
                  d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0 Z"
                  fill={p.color}
                />
              </svg>
            ))}

          <div className="absolute left-[13px] right-[11px] top-[11px] flex items-start justify-between">
            <div>
              <div
                className="text-[26px] font-extrabold leading-[26px] tracking-[-0.5px]"
                style={{ color: ink, textShadow: "0 2px 8px #0009" }}
              >
                {look.symbol}
              </div>
              <div
                className="num mt-1 text-[9px] uppercase tracking-[4px]"
                style={{ color: c.caption }}
              >
                {look.company}
              </div>
            </div>
            <span
              className="num flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.6px]"
              style={
                dust
                  ? {
                      color: "#B4AEC6",
                      borderColor: "#5A546E",
                      background: "#0D0B14AA",
                    }
                  : {
                      background: t.color,
                      borderColor: t.color,
                      color: "#0D0B14",
                    }
              }
            >
              <Gem fill={dust ? t.color : "#0D0B14"} size={10} />
              {badge || t.label}
            </span>
          </div>

          <div
            className="absolute inset-x-0 bottom-0 border-t px-[13px] py-2 backdrop-blur-[10px]"
            style={{
              top: A.panelY,
              borderColor: `${t.color}66`,
              background: `linear-gradient(180deg, ${c.panel}be, ${c.panel}f5)`,
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span
                className="text-[50px] font-extrabold leading-[50px] tracking-[-2px]"
                style={{ color: dust ? "#C9C2D8" : ink }}
              >
                {mult}
              </span>
              <span
                className="num text-[13px] font-bold uppercase"
                style={{ color: dust ? "#A9A3BC" : t.color }}
              >
                {subtitle}
              </span>
            </div>
            <div className="num mt-[5px] flex justify-between text-[10px] text-[#E4DFF2]">
              <span>{metaLeft || "VRF sealed draw"}</span>
              <span style={{ color: dust ? "#A9A3BC" : "#9DF3FF" }}>
                {metaRight || t.odds}
              </span>
            </div>
            <div className="num mt-[8px] flex justify-between border-t border-white/15 pt-1.5 text-[8.5px] uppercase tracking-[0.8px] text-[#A9A3BC]">
              <span>Clutch · {look.company}</span>
              <span>Series 01</span>
            </div>
          </div>
        </div>
      </div>
    </Scaled>
  );
}
