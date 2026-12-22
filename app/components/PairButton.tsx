import { useEffect, useState } from "react";
import { Swords } from "lucide-react";
import { hex } from "@/lib/clutch-chain";

export default function PairButton({
  player,
  onSearch,
  autoStart = false,
}: {
  player: string;
  onSearch?: (v: boolean) => void;
  autoStart?: boolean;
}) {
  const [ticket, setTicket] = useState("");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!autoStart || ticket || failed) return;
    setTicket(hex(Array.from(crypto.getRandomValues(new Uint8Array(16)))));
    onSearch?.(true);
  }, [autoStart, player, ticket, failed, onSearch]);
  useEffect(() => {
    if (!ticket) return;
    let stop = false,
      timer: number,
      matched = false;
    const started = Date.now();
    const post = (leave = false) =>
      fetch("/api/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, player, leave }),
        signal: AbortSignal.timeout(4500),
        keepalive: leave,
      });
    async function poll() {
      try {
        const response = await post();
        if (stop) return;
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          setError(body.error || "Matchmaking is unavailable. Try again.");
          setFailed(true);
          setTicket("");
          onSearch?.(false);
          return;
        }
        const { match, host, bot } = await response.json();
        setError("");
        if (match && /^[a-f0-9]{32}$/.test(match)) {
          matched = true;
          sessionStorage.setItem("quick-open-" + match, ticket);
          if (bot) sessionStorage.setItem("house-bot-" + match, ticket);
          location.assign(
            "/clutch?" + (host ? "open" : "match") + "=" + match +
              "&mode=quick" + (bot ? "&bot=1" : ""),
          );
          return;
        }
      } catch {
        if (stop) return;
        if (Date.now() - started >= 6_500) {
          setError("Matchmaking did not respond. Try again.");
          setFailed(true);
          setTicket("");
          onSearch?.(false);
          return;
        }
        setError("Reconnecting…");
      }
      if (!stop) timer = window.setTimeout(poll, 250);
    }
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
      if (!matched) void post(true).catch(() => {});
    };
  }, [ticket, player, onSearch]);
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        className="button-secondary"
        onClick={() => {
          onSearch?.(!ticket);
          setError("");
          setFailed(!!ticket);
          setTicket(ticket ? "" : hex(Array.from(crypto.getRandomValues(new Uint8Array(16)))));
        }}
      >
        <Swords size={15} className="text-[#22d3ee]" />
        {ticket
          ? error
            ? "Reconnecting… Cancel"
            : "Waiting for rival… Cancel"
          : failed
            ? "Try quick match again"
            : "Quick match"}
      </button>
      {failed && error && <span role="alert" className="max-w-72 text-center text-xs text-[#ff6b4a]">{error}</span>}
    </div>
  );
}
