"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="py-24">
      <div className="surface mx-auto max-w-md p-8 text-center">
        <p className="kicker text-[#22d3ee]">Recoverable error</p>
        <h1 className="display mt-3 text-3xl text-white">Clutch hit a snag.</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#94a3b8]">
          Your wallet and on-chain match are still intact. Reload to continue.
        </p>
        <button onClick={reset} className="button-primary mt-6">
          Try again
        </button>
      </div>
    </div>
  );
}
