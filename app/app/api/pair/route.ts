import { randomBytes } from "node:crypto";
import { reserveHouse } from "@/lib/house-queue";

// Short-lived Clutch introductions. No credentials, funds, or outcomes live here.
type Entry = {
  player: string;
  seen: number;
  created: number;
  match?: string;
  host?: boolean;
  bot?: boolean;
};
const tickets = new Map<string, Entry>();
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{32}$/.test(value);

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const raw = await request.text();
  if (raw.length > 512) return new Response(null, { status: 413 });
  try {
    const { ticket, player, leave } = JSON.parse(raw);
    if (!validId(ticket) || typeof player !== "string" ||
      !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(player)) throw Error();
    const now = Date.now();
    for (const [id, entry] of tickets)
      if (now - entry.seen > (entry.match ? 60_000 : 6_500)) tickets.delete(id);
    if (leave) {
      tickets.delete(ticket);
      return Response.json({});
    }
    let mine = tickets.get(ticket);
    if (!mine) {
      if (tickets.size >= 500) return new Response(null, { status: 503 });
      mine = { player, seen: now, created: now };
      tickets.set(ticket, mine);
    }
    if (mine.player !== player) throw Error();
    mine.seen = now;
    if (!mine.match) {
      const peer = Array.from(tickets.values()).find(
        (entry) => !entry.match && entry.player !== player,
      );
      if (peer) {
        mine.match = peer.match = randomBytes(16).toString("hex");
        peer.host = true;
      } else if (now - mine.created >= 8_000) {
        const id = randomBytes(16).toString("hex");
        if (await reserveHouse(id, ticket, player).catch(() => false)) {
          mine.match = id;
          mine.host = true;
          mine.bot = true;
        }
      }
    }
    return Response.json(
      { match: mine.match, host: !!mine.host, bot: !!mine.bot },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response(null, { status: 400 });
  }
}
