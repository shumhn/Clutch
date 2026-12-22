"use client";

// Zero-dependency Web Audio micro-SFX for tactile pack ripping & card reveals.
// Gracefully no-ops if audio is blocked or disabled.

let ctx: AudioContext | null = null;
function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  return ctx;
}

export function playRipSfx(enabled: boolean) {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  // Crisp foil tear burst (bandpass-filtered white noise)
  const dur = 0.24;
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(2200, now);
  filter.frequency.exponentialRampToValueAtTime(5800, now + dur);
  filter.Q.value = 1.4;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(now);
}

export function playFlipSfx(enabled: boolean, rare = false) {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = rare ? "triangle" : "sine";
  osc.frequency.setValueAtTime(rare ? 523.25 : 420, now);
  osc.frequency.exponentialRampToValueAtTime(rare ? 1046.5 : 640, now + (rare ? 0.24 : 0.1));
  gain.gain.setValueAtTime(rare ? 0.12 : 0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + (rare ? 0.34 : 0.14));
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + (rare ? 0.36 : 0.16));
}

export function playClutchSfx(enabled: boolean) {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  [330, 493.88, 659.25].forEach((freq, i) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + i * 0.045);
    gain.gain.setValueAtTime(0.09, now + i * 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.24);
    osc.connect(gain).connect(ac.destination);
    osc.start(now + i * 0.045);
    osc.stop(now + i * 0.045 + 0.26);
  });
}

export function playWinSfx(enabled: boolean) {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + i * 0.075);
    gain.gain.setValueAtTime(0.09, now + i * 0.075);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.42);
    osc.connect(gain).connect(ac.destination);
    osc.start(now + i * 0.075);
    osc.stop(now + i * 0.075 + 0.44);
  });
}
