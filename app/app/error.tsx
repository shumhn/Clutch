"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const chunkFailed = error.name === "ChunkLoadError";
  const chunkErrorMessage = error.message;

  useEffect(() => {
    if (!chunkFailed) return;

    // A reload requests the current build. Retry each missing chunk once per tab.
    const retryKey = `clutch:chunk-reload:${chunkErrorMessage}`;
    try {
      if (sessionStorage.getItem(retryKey)) return;
      sessionStorage.setItem(retryKey, "1");
    } catch {
      // The reload button still works if session storage is unavailable.
      return;
    }
    window.location.reload();
  }, [chunkFailed, chunkErrorMessage]);

  return (
    <div className="py-24">
      <div className="surface mx-auto max-w-md p-8 text-center">
        <p className="kicker text-[#22d3ee]">Recoverable error</p>
        <h1 className="display mt-3 text-3xl text-white">Clutch hit a snag.</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#94a3b8]">
          Your wallet and on-chain match are still intact. {chunkFailed ? "Reload" : "Try again"} to continue.
        </p>
        <button onClick={chunkFailed ? () => window.location.reload() : reset} className="button-primary mt-6">
          {chunkFailed ? "Reload page" : "Try again"}
        </button>
      </div>
    </div>
  );
}
