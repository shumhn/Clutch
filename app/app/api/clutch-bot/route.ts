import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { Connection, PublicKey } from "@solana/web3.js";
import { Match } from "@/lib/clutch-chain";
import { houseAddress, houseSeat } from "@/lib/house-queue";

export const runtime = "nodejs";
const available = (request: Request) => {
  const host = request.headers.get("host")?.split(":")[0];
  return (host === "127.0.0.1" || host === "localhost") &&
    process.env.HOUSE_BOT_ENABLED === "1" && !!process.env.HOUSE_BOT_KEYPAIR_PATH;
};
export async function GET(request: Request) {
  try {
    const enabled = available(request);
    const addr = enabled ? houseAddress()?.toString() ?? null : null;
    return Response.json({
      enabled: enabled && !!addr,
      address: addr,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ enabled: false, address: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
export async function POST(request: Request) {
  if (!available(request)) return Response.json({ error: "House bot unavailable." }, { status: 503 });
  const host = request.headers.get("host");
  if (!host || !["http://" + host, "https://" + host].includes(request.headers.get("origin") ?? ""))
    return Response.json({ error: "Same-origin request required." }, { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const raw = await request.text();
  if (raw.length > 512) return new Response(null, { status: 413 });
  try {
    const { id, ticket } = JSON.parse(raw);
    if (typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id) || typeof ticket !== "string")
      throw Error("Invalid match.");
    const seat = houseSeat(id, ticket);
    if (!seat) return Response.json({ error: "House reservation expired." }, { status: 403 });
    const base = new Connection(process.env.BASE_RPC ?? "https://rpc.magicblock.app/devnet", "confirmed");
    const match = new Match(base, id);
    const room = await match.read();
    if (!room || room === "delegated")
      return Response.json({ error: "Wait for the host pack to confirm." }, { status: 409 });
    if (!room.players[0].equals(new PublicKey(seat.player)))
      return Response.json({ error: "Host wallet does not match reservation." }, { status: 403 });
    const bot = houseAddress();
    if (!bot) throw Error("House wallet missing.");
    if (room.state !== 0) {
      if (room.players[1].equals(bot)) return Response.json({ ok: true, joined: true });
      return Response.json({ error: "The second seat is taken." }, { status: 409 });
    }
    if (seat.started && seat.pid) {
      try {
        process.kill(seat.pid, 0);
        return Response.json({ ok: true, started: true });
      } catch {
        seat.started = false;
      }
    }
    const root = join(process.cwd(), "..");
    const logs = join(root, "artifacts");
    mkdirSync(logs, { recursive: true });
    const fd = openSync(join(logs, "clutch-bot-" + id + ".log"), "a", 0o600);
    const child = spawn(process.execPath, [
      join(root, "node_modules", "tsx", "dist", "cli.mjs"),
      join(process.cwd(), "scripts", "clutch-bot.ts"),
      id,
      request.headers.get("origin")!,
    ], { cwd: root, env: process.env, detached: true, stdio: ["ignore", fd, fd] });
    closeSync(fd);
    if (!child.pid) throw Error("Could not launch house bot.");
    child.unref();
    seat.started = true;
    seat.pid = child.pid;
    return Response.json({ ok: true, started: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message.slice(0, 120) : "House bot failed." },
      { status: 500 });
  }
}
