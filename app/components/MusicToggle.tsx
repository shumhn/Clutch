"use client";

import { useSyncExternalStore } from "react";
import { Music2, Play } from "lucide-react";

type MusicState = "loading" | "waiting" | "playing" | "off" | "error";

declare global {
  interface Window {
    clutchMusic?: { state: MusicState; toggle: () => void };
  }
}

function subscribe(update: () => void) {
  window.addEventListener("clutch:music", update);
  return () => window.removeEventListener("clutch:music", update);
}

export default function MusicToggle() {
  const state = useSyncExternalStore(
    subscribe,
    () => window.clutchMusic?.state ?? "loading",
    () => "loading" as const,
  );
  const playing = state === "playing";
  const waiting = state === "waiting";
  const label = {
    loading: "Loading music",
    waiting: "Play music",
    playing: "Music on",
    off: "Music off",
    error: "Retry music",
  }[state];

  return (
    <button
      type="button"
      data-music-toggle
      aria-label="Background music"
      aria-pressed={playing}
      title={playing ? "Turn music off" : label}
      onClick={() => window.clutchMusic?.toggle()}
      className="glass inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-300 hover:bg-white/10 aria-pressed:border-cyan-400/30 aria-pressed:text-cyan-300"
    >
      <span className="relative" aria-hidden="true">
        {waiting ? <Play size={15} className="text-cyan-300" /> : <Music2 size={15} />}
        {(state === "off" || state === "error") && <span className="absolute left-0 top-1/2 h-0.5 w-full rotate-45 bg-current" />}
      </span>
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}
