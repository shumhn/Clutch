import { readFileSync } from "node:fs";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { USDC_MINT } from "./consts";

type Seat = { ticket: string; player: string; created: number; started: boolean; pid?: number };
const globalQueue = globalThis as typeof globalThis & {
  houseQueue?: Map<string, Seat>;
};
const queue = (globalQueue.houseQueue ??= new Map<string, Seat>());
export const houseAddress = () => {
  const path = process.env.HOUSE_BOT_KEYPAIR_PATH;
  if (!path) return null;
  return Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))),
  ).publicKey;
};
export async function reserveHouse(id: string, ticket: string, player: string) {
  if (process.env.HOUSE_BOT_ENABLED !== "1" || !process.env.HOUSE_BOT_KEYPAIR_PATH)
    return false;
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
