import type { ReactNode } from "react";

/** Draws a fixed-size holo card (286x408) or pack (220x330) cleanly at any width. */
export function Scaled({
  w,
  h,
  width,
  children,
}: {
  w: number;
  h: number;
  width: number;
  children: ReactNode;
}) {
  return (
    <div style={{ width, height: (h * width) / w }} className="shrink-0">
      <div
        style={{
          width: w,
          height: h,
          transform: `scale(${width / w})`,
          transformOrigin: "0 0",
        }}
      >
        {children}
      </div>
    </div>
  );
}
