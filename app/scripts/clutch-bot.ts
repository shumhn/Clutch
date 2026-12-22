/** Funded devnet rival. It follows the same five-round rules as a human. */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Connection, Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { USDC_MINT } from "../lib/consts";
import { delay, Match, privateConnection, routed, send, verify } from "../lib/clutch-chain";

const id = process.argv[2] ?? "";
const origin = process.argv[3] ?? "";
const sessionDir = process.env.HOUSE_BOT_SESSION_DIR ??
  (process.env.PUBLIC_QUICK_MATCH === "1" ? tmpdir() : "keys");
const sessionFile = join(sessionDir, "clutch-bot-session-" + id + ".json");
function validOrigin(value: string) {
  try {
    const parsed = new URL(value);
    const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
    if (isLocal) return parsed.protocol === "http:" || parsed.protocol === "https:";
    return process.env.PUBLIC_QUICK_MATCH === "1" && parsed.protocol === "https:";
  } catch {
    return false;
  }
}
async function run() {
  const rawSecret = process.env.HOUSE_BOT_KEYPAIR ??
    (process.env.HOUSE_BOT_KEYPAIR_PATH
      ? readFileSync(process.env.HOUSE_BOT_KEYPAIR_PATH, "utf8")
      : null);
  if (!/^[a-f0-9]{32}$/.test(id) || !validOrigin(origin) || !rawSecret)
    throw Error("Invalid Clutch match configuration.");
  const bot = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(rawSecret)));
  const base = new Connection(process.env.BASE_RPC ?? "https://rpc.magicblock.app/devnet", "confirmed");
  if (await base.getGenesisHash() !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") throw Error("Expected devnet.");
  const match = new Match(base, id);
  const session = existsSync(sessionFile)
    ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(sessionFile, "utf8"))))
    : Keypair.generate();
  void privateConnection(session).catch(() => {}); // Retry on demand after delegation.
  let er: Connection | undefined;
  let failures = 0;
  let actions = 0;
  let chosen = false;
  const end = Date.now() + 22 * 60_000;
  const release = async () => {
    const amount = await base.getBalance(session.publicKey);
    if (amount > 5000) {
      const tx = new Transaction().add(SystemProgram.transfer({
        fromPubkey: session.publicKey, toPubkey: bot.publicKey, lamports: amount - 5000,
      }));
      console.log("Session return", await send(base, tx, session));
    }
  };
  console.log("Clutch bot", id, bot.publicKey.toString());
  while (Date.now() < end && actions < 50) {
    let wait = 550;
    try {
      const now = Math.floor(Date.now() / 1000);
      const room = await match.read();
      if (!room) throw Error("Host pack missing.");
      if (room === "delegated") {
        if (!er && (await Promise.all([routed(match.room), routed(match.deck)])).every(Boolean))
          er = await privateConnection(session);
        const state = er && await match.read(er);
        if (!state || state === "delegated" || !er) { await delay(900); continue; }
        if (!state.players[1].equals(bot.publicKey) || !state.sessions[1].equals(session.publicKey)) throw Error("House seat changed.");
        const late = now > state.deadline.toNumber();
        if (state.state === 1 && !late) {
          actions++; console.log("Shuffle", await match.shuffle(er, session));
        } else if (state.state === 3 && state.phase === 0 && (!(state.ready & 2) || late)) {
          await delay(1000);
          actions++; console.log("Scratch", state.round, await match.scratch(er, session, state.round));
        } else if (state.state === 3 && state.phase === 1 && (!(state.choiceReady & 2) || late)) {
          const baseCard = state.baseCards[state.round * 2 + 1];
          const useClutch = !chosen && !late && (state.round === 4 || state.round >= 2 && baseCard === 0);
          actions++; console.log("Choice", state.round, useClutch, await match.choose(er, session, state.round, useClutch));
          if (useClutch) chosen = true;
        } else if (state.state === 4 || state.state === 6 || late && [1, 2].includes(state.state)) {
          actions++; console.log("Commit", await match.finish(er, session));
        }
      } else {
        er = undefined;
        if (room.state === 0) {
          if (room.players[1].equals(bot.publicKey)) {
            if (!room.sessions[1].equals(session.publicKey)) throw Error("House session changed.");
          } else if (!room.players[1].equals(SystemProgram.programId)) {
            console.log("Human joined first. Exiting."); return;
          } else {
            const [balance, funds] = await Promise.all([
              base.getBalance(bot.publicKey),
              base.getTokenAccountBalance(getAssociatedTokenAddressSync(USDC_MINT, bot.publicKey)),
            ]);
            if (balance < 30_000_000) throw Error("Bot needs SOL.");
            if (BigInt(funds.value.amount) < 5_000_000n) throw Error("Bot needs 5 mock USDC.");
            mkdirSync(sessionDir, { recursive: true });
            writeFileSync(sessionFile, JSON.stringify(Array.from(session.secretKey)), { mode: 0o600 });
            actions++; console.log("Join", await send(base,
              await match.enroll(bot.publicKey, session.publicKey, true, 22_000_000), bot));
            wait = 0;
          }
        } else if (!room.players[1].equals(bot.publicKey)) {
          console.log("House seat taken. Exiting."); return;
        } else if (room.state === 1 && now < room.deadline.toNumber()) {
          actions++; console.log("Delegate", await match.route(session));
          wait = 0;
        } else if (room.state === 4) {
          if (!await verify(room)) throw Error("Draw verification failed.");
          const index = [0, 1, 2, 3, 4].find((i) => !(room.paid & (1 << i)));
          if (index !== undefined) {
            const tx = await match.payout(room, bot.publicKey, index);
            if (tx) { actions++; console.log("Payout", index, await send(base, tx, bot)); }
          }
        } else if (room.state === 5 || room.state === 7) {
          await release(); console.log("Settled", id); return;
        } else if (room.state === 6 || [0, 1].includes(room.state) && now > room.deadline.toNumber()) {
          actions++; console.log("Refund", await send(base, await match.refund(room, bot.publicKey), bot));
        }
      }
      failures = 0;
    } catch (e) {
      er = undefined;
      console.warn("Retrying", String(e).replace(/token=[^\s]+/g, "token=hidden").slice(0, 180));
      if (++failures >= 12) throw Error("Repeated Clutch bot errors.");
    }
    await delay(failures ? 1600 : wait);
  }
  throw Error("Clutch bot limit reached; match can still settle by timeout.");
}
run().catch((e) => { console.error(String(e).replace(/token=[^\s]+/g, "token=hidden").slice(0, 180)); process.exitCode = 1; });
