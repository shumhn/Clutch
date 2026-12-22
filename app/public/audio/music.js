// Runs as soon as the document arrives, before React mounts the header.
(() => {
  if (window.clutchMusic) return;
  const preference = "clutch.music.v1";
  const Audio = window.AudioContext || window.webkitAudioContext;
  let context, gain, buffer, source;
  let loading = false;
  let enabled = true;
  let offset = 0;
  let started = 0;
  try {
    enabled = localStorage.getItem(preference) !== "off";
  } catch { /* Storage is optional. */ }

  const player = window.clutchMusic = { state: "loading", toggle };
  function publish(state) {
    if (player.state === state) return;
    player.state = state;
    window.dispatchEvent(new Event("clutch:music"));
  }

  function sync() {
    if (!enabled || document.hidden) {
      if (source) {
        const now = context.currentTime;
        offset = (offset + now - started) % buffer.duration;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 0.03);
        source.stop(now + 0.16);
        source = null;
      }
      if (!enabled) publish("off");
      return;
    }
    if (!context || context.state !== "running") {
      publish("waiting");
      return;
    }
    if (!buffer) {
      publish("loading");
      return;
    }
    if (!source) {
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      gain = context.createGain();
      source.connect(gain).connect(context.destination);
      started = context.currentTime;
      gain.gain.setValueAtTime(0, started);
      gain.gain.linearRampToValueAtTime(0.105, started + 0.35);
      source.start(started, offset);
    }
    publish("playing");
  }

  function resume() {
    if (enabled && context && context.state !== "running") {
      void context.resume().then(sync, () => { if (enabled) publish("waiting"); });
    }
  }

  async function load() {
    if (loading || buffer) return;
    loading = true;
    try {
      const response = await fetch("/audio/last-draw.mp3");
      if (!response.ok) throw new Error("Soundtrack unavailable");
      buffer = await context.decodeAudioData(await response.arrayBuffer());
    } finally {
      loading = false;
    }
  }

  async function start() {
    try {
      if (!context) {
        context = new Audio();
        context.addEventListener("statechange", sync);
      }
      resume();
      sync();
      await load();
      sync();
    } catch {
      if (!enabled) return;
      enabled = false;
      publish("error");
    }
  }

  function toggle() {
    if (player.state === "waiting") {
      resume();
      return;
    }
    enabled = !enabled;
    if (enabled) void start();
    else sync();
    try {
      localStorage.setItem(preference, enabled ? "on" : "off");
    } catch { /* Storage is optional. */ }
  }

  // A click on Play music must unlock audio without immediately muting it.
  function unlock(event) {
    if (event.target instanceof Element && event.target.closest("[data-music-toggle]")) return;
    resume();
  }
  for (const event of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) {
    window.addEventListener(event, unlock, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", sync);
  if (enabled) void start();
  else sync();
})();
