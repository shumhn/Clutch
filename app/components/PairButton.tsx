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
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!autoStart || ticket) return;
    setTicket(hex(Array.from(crypto.getRandomValues(new Uint8Array(16)))));
    onSearch?.(true);
  }, [autoStart, player, ticket, onSearch]);
  useEffect(() => {
    if (!ticket) return;
    let stop = false,
      timer: number;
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
        const { match, host, bot } = await (await post()).json();
        if (stop) return;
        setError(false);
        if (match && /^[a-f0-9]{32}$/.test(match)) {
          if (bot) sessionStorage.setItem("house-bot-" + match, ticket);
          location.assign(
            "/clutch?" + (host ? "open" : "match") + "=" + match +
              "&mode=quick" + (bot ? "&bot=1" : ""),
          );
          return;
        }
      } catch {
        if (!stop) setError(true);
      }
      if (!stop) timer = window.setTimeout(poll, 1100);
    }
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
      void post(true).catch(() => {});
    };
  }, [ticket, player]);
  return (
    <button
      className="bt-pair"
      onClick={() => {
        onSearch?.(!ticket);
        setError(false);
        setTicket(
          ticket
            ? ""
            : hex(Array.from(crypto.getRandomValues(new Uint8Array(16)))),
        );
      }}
    >
      <Swords size={16} />
      {ticket
        ? error
          ? "Reconnecting… Cancel"
          : "Waiting for opponent… Cancel"
        : "Quick match"}
    </button>
  );
}
