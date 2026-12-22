"use client";

import { useId } from "react";

/** Original Clutch mark: split diamond in Glacier Cyan (#22D3EE) & Flame Coral (#FF6B4A). */
export function ClutchLogoMark({ size = 30 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  const gradL = `cl-l-${id}`;
  const gradR = `cl-r-${id}`;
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
      {/* Left cyan blade */}
      <path d="M14.7 6 6.8 16l7.9 10v-5.3L10.8 16l3.9-4.7V6Z" fill={`url(#${gradL})`} />
      {/* Right flame blade */}
      <path d="M17.3 6v5.3l3.9 4.7-3.9 4.7V26l7.9-10-7.9-10Z" fill={`url(#${gradR})`} />
      {/* Center spark */}
      <circle cx="16" cy="16" r="1.7" fill="#FFFFFF" />
    </svg>
  );
}

export default function BrandMark() {
  return (
    <span className="flex items-center gap-2.5">
      <ClutchLogoMark size={30} />
      <span className="subhead text-[17px] tracking-tight text-white">
        clutch<span className="text-[#22D3EE]">.</span>
      </span>
    </span>
  );
}
