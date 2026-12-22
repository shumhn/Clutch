import { readFileSync } from "node:fs";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { USDC_MINT } from "./consts";

type Seat = { ticket: string; player: string; created: number; started: boolean; pid?: number };
const globalQueue = globalThis as typeof globalThis & {
  houseQueue?: Map<string, Seat>;
};
const queue = (globalQueue.houseQueue ??= new Map<string, Seat>());
export const isLocalHost = (request: Request) => {
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase();
  return host === "localhost" || host === "127.0.0.1";
};
export const quickMatchAllowed = (request: Request) =>
  isLocalHost(request) || process.env.PUBLIC_QUICK_MATCH === "1";
export const houseOnly = () => process.env.PUBLIC_QUICK_MATCH === "1";
export const sameOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  if (houseOnly() && origin === process.env.QUICK_MATCH_ORIGIN) return true;
  const hosts = new Set(
    [request.headers.get("host"), request.headers.get("x-forwarded-host")]
      .flatMap((value) => (value ? value.split(",") : []))
      .map((value) => value.trim())
      .filter(Boolean),
  );
  for (const host of hosts) {
    if (origin === "http://" + host || origin === "https://" + host) return true;
  }
  return false;
};
export const houseBotConfigured = () =>
  process.env.HOUSE_BOT_ENABLED === "1" &&
  Boolean(process.env.HOUSE_BOT_KEYPAIR || process.env.HOUSE_BOT_KEYPAIR_PATH);
const loadHouseKeypair = () => {
  const raw = process.env.HOUSE_BOT_KEYPAIR ??
    (process.env.HOUSE_BOT_KEYPAIR_PATH
      ? readFileSync(process.env.HOUSE_BOT_KEYPAIR_PATH, "utf8")
      : null);
  if (!raw) return null;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
};
export const houseAddress = () => {
  try {
    return loadHouseKeypair()?.publicKey ?? null;
  } catch {
    return null;
  }
};
export async function reserveHouse(id: string, ticket: string, player: string) {
  if (!houseBotConfigured()) return false;
  const now = Date.now();
  let active = 0;
  for (const [key, value] of queue) {
    if (now - value.created > (value.started ? 30 : 10) * 60_000) {
      queue.delete(key);
      continue;
    }
    if (!value.started) active++;
    else if (value.pid) {
      try { process.kill(value.pid, 0); active++; } catch { /* Restartable. */ }
    }
  }
  if (active >= 3) return false;
  const bot = houseAddress();
  if (!bot || bot.equals(new PublicKey(player))) return false;
  const base = new Connection(process.env.BASE_RPC ?? "https://rpc.magicblock.app/devnet", "confirmed");
  const [sol, usdc] = await Promise.all([
    base.getBalance(bot),
    base.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC_MINT, bot)).catch(() => null),
  ]);
  if (sol < 30_000_000 || !usdc || BigInt(usdc.value.amount) < 5_000_000n)
    return false;
  queue.set(id, { ticket, player, created: now, started: false });
  return true;
}
export function houseSeat(id: string, ticket: string) {
  const seat = queue.get(id);
  return seat && seat.ticket === ticket && Date.now() - seat.created < 10 * 60_000
    ? seat
    : null;
}
export function releaseHouse(id: string, ticket: string) {
  const seat = queue.get(id);
  if (seat?.ticket === ticket && !seat.started) queue.delete(id);
}
