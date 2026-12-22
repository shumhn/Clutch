/** Quick Match integration test with the real funded Clutch House bot. */
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { Connection, Keypair } from "@solana/web3.js";
import { delay, Match, privateConnection, routed, send, verify } from "../lib/clutch-chain";

const origin = new URL(process.env.CLUTCH_TEST_ORIGIN ?? "http://127.0.0.1:3211").origin;
const base = new Connection("https://rpc.magicblock.app/devnet", "confirmed");
const host = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync("keys/clutch-a.json", "utf8"))));
const session = Keypair.generate();
const ticket = randomBytes(16).toString("hex");
const post = async (path: string, body: object) => {
  const response = await fetch(origin + path, { method: "POST",
    headers: { "content-type": "application/json", origin }, body: JSON.stringify(body) });
  const json = await response.json();
  if (!response.ok) throw Error(`${path}: ${JSON.stringify(json)}`);
  return json;
};
async function run() {
  const body = { ticket, player: host.publicKey.toString() };
  let reservation: { bot?: boolean; match?: string } = {};
  for (let i = 0; i < 13 && !reservation.match; i++) {
    reservation = await post("/api/pair", body);
    if (!reservation.match) await delay(1000);
  }
  console.log("Quick match response", reservation);
  if (!reservation.bot || !reservation.match) throw Error("Funded bot reservation missing.");
  const id = reservation.match as string;
  console.log("Reserved", id);
  const match = new Match(base, id);
  console.log("Host open", await send(base,
    await match.enroll(host.publicKey, session.publicKey, false, 22_000_000), host));
  console.log("Bot launch", await post("/api/clutch-bot", { id, ticket }));
  let er: Connection | undefined;
  let last = "";
  let success = false;
  const end = Date.now() + 8 * 60_000;
  while (Date.now() < end) {
    const baseRoom = await match.read();
    if (baseRoom === "delegated") {
      if (!er && await routed(match.room) && await routed(match.deck)) er = await privateConnection(session);
      const room = er && await match.read(er);
      if (!room || room === "delegated" || !er) { await delay(800); continue; }
      const tag = `${room.state}:${room.round}:${room.phase}:${room.ready}:${room.choiceReady}`;
      if (tag !== last) { console.log("State", tag); last = tag; }
      if (room.state === 3 && room.phase === 0 && !(room.ready & 1)) {
        console.log("Scratch", room.round, await match.scratch(er, session, room.round));
      } else if (room.state === 3 && room.phase === 1 && !(room.choiceReady & 1)) {
        console.log("Choose", room.round, await match.choose(er, session, room.round, room.round === 2));
      }
    } else if (baseRoom) {
      const tag = `${baseRoom.state}:${baseRoom.round}:${baseRoom.paid}`;
      if (tag !== last) { console.log("Base", tag); last = tag; }
      if (baseRoom.state === 5) {
        if (!await verify(baseRoom)) throw Error("VRF proof failed.");
        writeFileSync("artifacts/clutch-bot-" + id + ".json", JSON.stringify({
          id, room: match.room.toString(), cards: baseRoom.cards, baseCards: baseRoom.baseCards,
          clutchAt: baseRoom.clutchAt, assets: baseRoom.assets, verified: true,
        }, null, 2));
        console.log("Bot settled and verified", id);
        success = true; break;
      }
      if (baseRoom.state === 6 || baseRoom.state === 7) throw Error("Bot match refunded.");
    }
    await delay(700);
  }
  if (!success) throw Error("Timed out waiting for House bot settlement.");
}
run().catch((e) => { console.error(String(e).replace(/token=[^\s]+/g, "token=hidden")); process.exitCode = 1; });
