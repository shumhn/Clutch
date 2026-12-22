/** Explicit devnet test harness. Never import this file into the Next application. */
import {
  Connection,
  Keypair,
  Transaction,
  SystemProgram,
  PublicKey,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  unpackAccount,
} from "@solana/spl-token";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import {
  ata,
  bank,
  delay,
  hex,
  historyOf,
  Match,
  PID,
  privateConnection,
  routed,
  send,
  stocks,
  units,
  verify,
  type State,
} from "../lib/clutch-chain";
import { score } from "../lib/clutch";
import { CLUTCH_ODDS_V2, clutchTable } from "../lib/clutch-odds";
import { USDC_MINT } from "../lib/consts";

const base = new Connection("https://rpc.magicblock.app/devnet", "confirmed");
function key(file: string, generate = false) {
  if (generate && !existsSync(file))
    writeFileSync(
      file,
      JSON.stringify(Array.from(Keypair.generate().secretKey)),
      { mode: 0o600, flag: "wx" },
    );
  return Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))),
  );
}
const wallets = () =>
  ["a", "b", "session-a", "session-b"].map((s) =>
    key("keys/clutch-" + s + ".json", true),
  );
const balance = async (owner: PublicKey, mint: PublicKey) => {
  const address = ata(owner, mint);
  const info = await base.getAccountInfo(address);
  return info ? unpackAccount(address, info).amount : 0n;
};
async function fund() {
  const admin = key(homedir() + "/.config/solana/id.json");
  const [a, b, s, t] = wallets();
  const first = new Transaction();
  for (const player of [a, b, s, t]) {
    const diff =
      (player === a || player === b ? 40000000 : 26000000) -
      (await base.getBalance(player.publicKey));
    if (diff > 0)
      first.add(
        SystemProgram.transfer({
          fromPubkey: admin.publicKey,
          toPubkey: player.publicKey,
          lamports: diff,
        }),
      );
  }
  for (const owner of [a.publicKey, b.publicKey, bank]) {
    const address = ata(owner, USDC_MINT);
    first.add(
      createAssociatedTokenAccountIdempotentInstruction(
        admin.publicKey,
        address,
        owner,
        USDC_MINT,
      ),
    );
    if (!owner.equals(bank) && (await balance(owner, USDC_MINT)) < 30000000n)
      first.add(
        createMintToInstruction(USDC_MINT, address, admin.publicKey, 30000000n),
      );
  }
  console.log("test wallets", await send(base, first, admin));
  for (const [i, mint] of stocks.entries()) {
    const prizes = new Transaction();
    const address = ata(bank, mint);
    prizes.add(
      createAssociatedTokenAccountIdempotentInstruction(
        admin.publicKey,
        address,
        bank,
        mint,
      ),
    );
    if ((await balance(bank, mint)) < BigInt(units[i]) * 10000n)
      prizes.add(
        createMintToInstruction(
          mint,
          address,
          admin.publicKey,
          BigInt(units[i]) * 200000n,
        ),
      );
    console.log("prize inventory", i, await send(base, prizes, admin));
  }
}
async function poll<T>(
  fn: () => Promise<T>,
  ok: (x: T) => boolean,
  description: string,
  limit = 60,
) {
  const end = Date.now() + 1000 * limit;
  while (Date.now() < end) {
    const x = await fn();
    if (ok(x)) return x;
    await delay(600);
  }
  throw Error("Timed out waiting for " + description);
}
async function run() {
  assert.equal(
    await base.getGenesisHash(),
    "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
  );
  if (process.argv[2] === "fund") return fund();
  const [a, b, s, t] = wallets();
  const argument = process.argv[2];
  const id = argument || randomBytes(16).toString("hex");
  const match = new Match(base, id);
  console.log("match", id, match.room.toString());
  const output = "artifacts/clutch-" + id + ".json";
  const evidence = existsSync(output)
    ? JSON.parse(readFileSync(output, "utf8"))
    : { id, program: PID.toString(), room: match.room.toString(), steps: {} };
  const record = (name: string, sig: string) => {
    console.log(name, sig);
    evidence.steps[name] = sig;
    writeFileSync(output, JSON.stringify(evidence, null, 2));
  };
  let r = await match.read();
  if (!r) {
    record(
      "open",
      await send(base, await match.enroll(a.publicKey, s.publicKey, false), a),
    );
    r = await match.read();
  }
  if (r && r !== "delegated" && r.state === 0) {
    if (process.argv[3] === "refund") {
      record("cancel", await send(base, await match.refund(r, a.publicKey), a));
      return;
    }
    record(
      "join",
      await send(base, await match.enroll(b.publicKey, t.publicKey, true), b),
    );
    r = await match.read();
  }
  if (
    r &&
    r !== "delegated" &&
    r.state === 1 &&
    r.deadline.toNumber() > Date.now() / 1000
  ) {
    record("delegate", await match.route(s));
    r = "delegated";
  }
  if (r === "delegated") {
    const er = await privateConnection(s);
    const er2 = await privateConnection(t);
    const live = async () => {
      const current = await match.read(er);
      return current && current !== "delegated" ? current : null;
    };
    let state = (await poll(live, (x) => !!x, "room clone")) as State;
    console.log("TEE state", state.state);
    if (state.state === 1 && state.deadline.toNumber() > Date.now() / 1000) {
      await poll(
        async () => Promise.all([routed(match.room), routed(match.deck)]),
        (both) => both.every(Boolean),
        "TEE routing",
        25,
      );
      record("shuffle", await match.shuffle(er, s));
      state = (await live()) ?? state;
    }
    if (
      (state.state === 1 || state.state === 2) &&
      state.deadline.toNumber() > Date.now() / 1000
    ) {
      state = (await poll(
        live,
        (x) => !!x && x.state >= 3,
        "VRF",
        65,
      )) as State;
    }
    if (state.state === 3) {
      const visible = await er2.getAccountInfo(match.deck);
      assert.equal(visible, null, "sealed deck exposed");
      console.log("sealed read denied");
      evidence.sealedReadDenied = true;
    }
    if (state.state === 3) {
      evidence.commitment = hex(state.commitment);
      for (let i = state.round; i < 5; i++) {
        if (!(state.ready & 1)) record("a" + i, await match.scratch(er, s, i));
        const intermediate = await live();
        if (intermediate && intermediate.phase === 1) {
          state = intermediate;
        } else {
          assert.equal(intermediate?.round, i);
          assert(intermediate?.cards.slice(i * 2).every((x) => x === 0));
          record("b" + i, await match.scratch(er2, t, i));
          state = (await poll(live, (x) => !!x && x.phase === 1, "reveal")) as State;
        }
        assert.equal(state.cards[i * 2], state.baseCards[i * 2]);
        assert.equal(state.cards[i * 2 + 1], state.baseCards[i * 2 + 1]);
        record("choose-a" + i, await match.choose(er, s, i, i === 2));
        record("choose-b" + i, await match.choose(er2, t, i, i === 3));
        state = (await poll(live, (x) => !!x && x.round > i, "choice reveal")) as State;
        console.log("round", i, "asset", state.assets[i], "cards", state.cards.slice(i * 2, i * 2 + 2));
      }
    }
    record("commit", await match.finish(er, s));
    r = await poll(
      () => match.read(),
      (x) => !!x && x !== "delegated",
      "base handoff",
      100,
    );
  }
  if (!r || r === "delegated") throw Error("No settled state");
  if (r.state === 6 || r.state === 1) {
    record("refund", await send(base, await match.refund(r, s.publicKey), s));
    return;
  }
  if (r.state === 4) {
    assert.equal(await verify(r), true, "revealed draw verification");
    const balances = () =>
      Promise.all(
        [a, b].flatMap((k) => stocks.map((mint) => balance(k.publicKey, mint))),
      );
    const before = await balances();
    for (let i = 0; i < 5; i++) {
      if (r.paid & (1 << i)) continue;
      const payout = await match.payout(r, s.publicKey, i);
      if (payout) record("payout-" + i, await send(base, payout, s));
      r = (await match.read()) as State;
    }
    const after = await balances();
    const settled = r as State;
    const { awards } = score(settled.cards);
    const delta = after.map((x, i) => x - before[i]);
    assert.deepEqual(
      delta,
      delta.map((_, i) =>
        BigInt(awards[settled.assets.indexOf(i % 5)][Math.floor(i / 5)] * units[i % 5]),
      ),
    );
    evidence.transferred = delta.map(String);
    r = await match.read();
  }
  assert(r && r !== "delegated" && r.state === 5);
  assert.equal(await verify(r), true, "settled draw verification");
  if (!argument) {
    assert.equal(r.clutchUsed, CLUTCH_ODDS_V2 | 3, "both seats used the revised odds");
    assert.deepEqual(r.clutchAt, [2, 3]);
    evidence.clutch = r.clutchAt.map((round, seat) => {
      const i = round * 2 + seat;
      const replacement = r.cards[i];
      assert(clutchTable.some((tier) => tier.multiplier === replacement), "replacement tier");
      return { seat, round: round + 1, original: r.baseCards[i], replacement };
    });
    console.log("Clutch redraws", evidence.clutch);
  }
  const finalBalances = await Promise.all(
    [a, b].flatMap((k) => stocks.map((mint) => balance(k.publicKey, mint))),
  );
  const finalAwards = score(r.cards).awards;
  finalBalances.forEach((amount, i) => {
    const asset = i % 5;
    const round = r.assets.indexOf(asset);
    assert(amount >= BigInt(finalAwards[round][Math.floor(i / 5)] * units[asset]));
  });
  evidence.finalBalances = finalBalances.map(String);
  evidence.history = historyOf(r);
  evidence.seed = hex(r.randomness);
  evidence.outcome = score(r.cards);
  evidence.verified = await verify(r);
  writeFileSync(output, JSON.stringify(evidence, null, 2));
  console.log("Settled", evidence.outcome);
}
mkdirSync("keys", { recursive: true });
mkdirSync("artifacts", { recursive: true });
run().catch((e) => {
  console.error(
    String(e.message).replace(/token=[^\s]+/g, "token=REDACTED"),
    e.logs?.slice(-16),
  );
  process.exitCode = 1;
});
