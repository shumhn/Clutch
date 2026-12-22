import { randomBytes } from "node:crypto";
import { houseOnly, quickMatchAllowed, releaseHouse, reserveHouse, sameOrigin } from "@/lib/house-queue";
import { SEARCH_MS } from "@/lib/matchmaking";

// Local play can look for a human first. The public host reserves a House Bot immediately.
type Entry = {
  player: string;
  deadline: number;
  wake?: () => void;
  rival?: string;
  match?: string;
  host?: boolean;
  bot?: boolean;
  reservation?: Promise<boolean>;
};
const pairState = globalThis as typeof globalThis & { clutchTickets?: Map<string, Entry> };
const tickets = (pairState.clutchTickets ??= new Map<string, Entry>());
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{32}$/.test(value);

function leaveQueue(ticket: string, entry: Entry) {
  if (tickets.get(ticket) !== entry) return;
  tickets.delete(ticket);
  entry.wake?.();
  if (entry.bot && entry.match) releaseHouse(entry.match, ticket);
}

export async function POST(request: Request) {
  if (!quickMatchAllowed(request))
    return Response.json({ error: "Quick match is available only when enabled on the server." }, { status: 503 });
  if (request.headers.get("origin") && !sameOrigin(request))
    return Response.json({ error: "Same-origin request required." }, { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const raw = await request.text();
  if (raw.length > 512) return new Response(null, { status: 413 });
  try {
    const { ticket, player, leave, startedAt } = JSON.parse(raw);
    if (!validId(ticket) || typeof player !== "string" ||
      !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(player)) throw Error();
    const now = Date.now();
    for (const [id, entry] of tickets)
      if (now - entry.deadline > 60_000) tickets.delete(id);
    let mine = tickets.get(ticket);
    const returning = Boolean(mine);
    const botOnly = houseOnly();
    if (mine && mine.player !== player) throw Error();
    if (leave) {
      if (mine) leaveQueue(ticket, mine);
      return Response.json({});
    }
    if (!mine) {
      if (tickets.size >= 500) return new Response(null, { status: 503 });
      // Local browser and server share a clock. Include request / dev compilation
      // time in the search window, and cap the deadline server-side as well.
      const start = Number.isSafeInteger(startedAt) ? Math.min(now, startedAt) : now;
      mine = { player, deadline: botOnly ? now : Math.max(now, start + SEARCH_MS) };
      tickets.set(ticket, mine);
      const peer = mine.deadline > now && Array.from(tickets.values()).find(
        (entry) => !entry.match && entry.deadline > now && entry.player !== player,
      );
      if (peer) {
        mine.match = peer.match = randomBytes(16).toString("hex");
        peer.host = true;
        peer.rival = player;
        mine.rival = peer.player;
        peer.wake?.();
      } else if (mine.deadline > now) {
        const entry = mine;
        const cancel = () => leaveQueue(ticket, entry);
        request.signal.addEventListener("abort", cancel, { once: true });
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, entry.deadline - now);
          entry.wake = () => { clearTimeout(timer); resolve(); };
        });
        request.signal.removeEventListener("abort", cancel);
        delete entry.wake;
        if (tickets.get(ticket) !== mine) return Response.json({ cancelled: true });
        if (!mine.match) mine.deadline = Date.now();
      }
    }
    if (!mine.match && (botOnly || (returning && now >= mine.deadline))) {
      mine.match = randomBytes(16).toString("hex");
      mine.host = mine.bot = true;
      mine.reservation = reserveHouse(mine.match, ticket, player).catch(() => false);
    }
    if (mine.reservation) {
      const reserved = await mine.reservation;
      if (tickets.get(ticket) !== mine) {
        releaseHouse(mine.match!, ticket);
        return Response.json({ cancelled: true });
      }
      if (!reserved) {
        leaveQueue(ticket, mine);
        return Response.json(
          { error: "House bot is unavailable or needs devnet funds. Try again shortly." },
          { status: 503 },
        );
      }
    }
    return Response.json({
      match: mine.match, host: !!mine.host, bot: !!mine.bot, rival: mine.rival,
      fallback: !mine.match && Date.now() >= mine.deadline,
    });
  } catch {
    return new Response(null, { status: 400 });
  }
}
