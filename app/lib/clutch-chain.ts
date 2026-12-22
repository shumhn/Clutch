import { AnchorProvider, Program, type Idl } from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  ComputeBudgetProgram,
  SystemProgram,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  getDelegationRecord,
  DelegationStatus,
  getAuthToken,
  verifyTeeRpcIntegrity,
  DELEGATION_PROGRAM_ID,
  MAGIC_PROGRAM_ID,
  MAGIC_CONTEXT_ID,
  PERMISSION_PROGRAM_ID,
  EPHEMERAL_VAULT_ID,
  permissionPdaFromAccount,
  delegationRecordPdaFromDelegatedAccount,
  delegationMetadataPdaFromDelegatedAccount,
  delegateBufferPdaFromDelegatedAccountAndOwnerProgram,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import nacl from "tweetnacl";
import { USDC_MINT, EPHEMERAL_QUEUE, BASE_RPC } from "./consts";
import { clutchAssets, score } from "./clutch";
import idl from "./clutch.json";

export const PID = new PublicKey(idl.address);
export const TEE = "https://devnet-tee.magicblock.app";
export const stocks = clutchAssets.map((asset) => new PublicKey(asset.mint));
export const units = clutchAssets.map((asset) => asset.units);
const pda = (prefix: string, ...seeds: Uint8Array[]) =>
  PublicKey.findProgramAddressSync([Buffer.from(prefix), ...seeds], PID)[0];
export const bank = pda("bank");
export const ata = (owner: PublicKey, mint: PublicKey) =>
  getAssociatedTokenAddressSync(mint, owner, true);
export const treasury = ata(bank, USDC_MINT);
export const vaults = stocks.map((mint) => ata(bank, mint));
export const delay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));
export type State = {
  id: number[];
  state: number;
  players: PublicKey[];
  sessions: PublicKey[];
  round: number;
  phase: number;
  choiceReady: number;
  clutchUsed: number;
  clutchAt: number[];
  assets: number[];
  ready: number;
  paid: number;
  baseCards: number[];
  cards: number[];
  deadline: { toNumber(): number };
  commitment: number[];
  randomness: number[];
};
export const historyOf = (r: State) =>
  Array.from({ length: r.round }, (_, i) => [r.cards[2 * i], r.cards[2 * i + 1]] as [number, number]);
export const hex = (b: number[]) => Buffer.from(b).toString("hex");
const program = (connection: Connection) =>
  new Program(
    idl as Idl,
    new AnchorProvider(
      connection,
      {
        publicKey: PublicKey.default,
        signTransaction: async () => {
          throw Error("Explicit signer required");
        },
        signAllTransactions: async () => {
          throw Error("Explicit signer required");
        },
      },
      {},
    ),
  );
const tx = (limit = 350000) =>
  new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: limit }),
  );
export async function send(
  c: Connection,
  t: Transaction,
  k: Keypair,
  er = false,
) {
  const latest = await c.getLatestBlockhash("confirmed");
  t.feePayer = k.publicKey;
  t.recentBlockhash = latest.blockhash;
  t.sign(k);
  const raw = t.serialize();
  const signature = await c.sendRawTransaction(raw, {
    skipPreflight: er,
    preflightCommitment: "confirmed",
    maxRetries: 3,
  });
  for (let i = 0; i < 65; i++) {
    const s = (await c.getSignatureStatus(signature)).value;
    if (s?.err) {
      const logs = await c
        .getTransaction(signature, {
          commitment: "confirmed",
          maxSupportedTransactionVersion: 0,
        })
        .catch(() => null);
      throw Error(
        "Transaction " +
          signature +
          " failed " +
          JSON.stringify(s.err) +
          " " +
          (logs?.meta?.logMessages?.slice(-7).join(" ") ?? ""),
      );
    }
    if (
      s &&
      (er ||
        s.confirmationStatus === "confirmed" ||
        s.confirmationStatus === "finalized")
    )
      return signature;
    if (!er && i % 8 === 7)
      await c
        .sendRawTransaction(raw, { skipPreflight: true, maxRetries: 1 })
        .catch(() => {});
    await delay(er ? 180 : 550);
  }
  throw Error(
    "Confirmation pending for " +
      signature +
      ". Check the match before retrying.",
  );
}
let attested = 0;
// Overlap attestation and authentication with entry confirmation. Only reuse
// the same session's connection in memory, never its delegation checks.
let cached: { address: string; until: number; rpc: Promise<Connection> } | undefined;
export function privateConnection(session: Keypair) {
  const address = session.publicKey.toBase58();
  if (cached?.address === address && Date.now() < cached.until) return cached.rpc;
  const rpc = authenticate(session);
  cached = { address, until: Date.now() + 60_000, rpc };
  void rpc.catch(() => {
    if (cached?.rpc === rpc) cached = undefined;
  });
  return rpc;
}

async function authenticate(session: Keypair) {
  if (Date.now() > attested) {
    await verifyTeeRpcIntegrity(TEE);
    attested = Date.now() + 300000;
  }
  const auth = await getAuthToken(TEE, session.publicKey, async (m) =>
    nacl.sign.detached(m, session.secretKey),
  );
  return new Connection(TEE + "?token=" + auth.token, {
    commitment: "confirmed",
    wsEndpoint: TEE.replace("https", "wss") + "?token=" + auth.token,
  });
}
// Private validators may not be listed in the public router. Read the
// authoritative delegation record on Solana before using the pinned TEE.
const baseRpc = new Connection(BASE_RPC, "confirmed");
const validator = new PublicKey("MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo");
export async function routed(address: PublicKey) {
  const record = await getDelegationRecord(baseRpc, address, "confirmed");
  if (record.status !== DelegationStatus.Delegated) return false;
  if (!record.validator.equals(validator))
    throw Error("Unexpected match validator.");
  return true;
}
export class Match {
  readonly room: PublicKey;
  readonly deck: PublicKey;
  readonly bytes: number[];
  readonly baseProgram;
  readonly prizeVaults: PublicKey[];
  constructor(
    readonly base: Connection,
    readonly id: string,
  ) {
    if (!/^[a-f0-9]{32}$/.test(id)) throw Error("Invalid match link.");
    const bytes = Buffer.from(id, "hex");
    this.bytes = Array.from(bytes);
    this.room = pda("match", bytes);
    this.deck = pda("deck", bytes);
    this.baseProgram = program(base);
    this.prizeVaults = vaults;
  }
  async read(connection = this.base) {
    const info = await connection.getAccountInfo(this.room, "confirmed");
    if (!info) return null;
    if (info.owner.equals(DELEGATION_PROGRAM_ID)) return "delegated" as const;
    if (!info.owner.equals(PID)) throw Error("Unexpected match owner");
    return this.baseProgram.coder.accounts.decode(
      "matchRoom",
      info.data,
    ) as State;
  }
  async enroll(
    player: PublicKey,
    session: PublicKey,
    join: boolean,
    topUp = 0,
  ) {
    const a = {
      player,
      room: this.room,
      bank,
      treasury,
      funds: ata(player, USDC_MINT),
      tokenProgram: TOKEN_PROGRAM_ID,
    };
    const m = this.baseProgram.methods;
    const ix = join
      ? await m
          .join(session)
          .accountsPartial({
            ...a,
            apple: this.prizeVaults[0],
            tesla: this.prizeVaults[1],
            nvidia: this.prizeVaults[2],
            coinbase: this.prizeVaults[3],
            palantir: this.prizeVaults[4],
          })
          .instruction()
      : await m
          .open(this.bytes, session)
          .accountsPartial({
            ...a,
            deck: this.deck,
            systemProgram: SystemProgram.programId,
          })
          .instruction();
    const t = tx().add(ix);
    if (topUp)
      t.add(
        SystemProgram.transfer({
          fromPubkey: player,
          toPubkey: session,
          lamports: topUp,
        }),
      );
    return t;
  }
  async route(payer: Keypair) {
    const aux = (p: PublicKey) => [
      delegateBufferPdaFromDelegatedAccountAndOwnerProgram(p, PID),
      delegationRecordPdaFromDelegatedAccount(p),
      delegationMetadataPdaFromDelegatedAccount(p),
    ];
    const [bufferRoom, delegationRecordRoom, delegationMetadataRoom] = aux(
        this.room,
      ),
      [bufferDeck, delegationRecordDeck, delegationMetadataDeck] = aux(
        this.deck,
      );
    const ix = await this.baseProgram.methods
      .route(this.bytes)
      .accountsPartial({
        payer: payer.publicKey,
        room: this.room,
        deck: this.deck,
        bufferRoom,
        delegationRecordRoom,
        delegationMetadataRoom,
        bufferDeck,
        delegationRecordDeck,
        delegationMetadataDeck,
        ownerProgram: PID,
        delegationProgram: DELEGATION_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
    return send(this.base, tx(600000).add(ix), payer);
  }
  accounts(k: Keypair) {
    return {
      payer: k.publicKey,
      room: this.room,
      deck: this.deck,
      permission: permissionPdaFromAccount(this.deck),
      permissionProgram: PERMISSION_PROGRAM_ID,
      ephemeralVault: EPHEMERAL_VAULT_ID,
      magicProgram: MAGIC_PROGRAM_ID,
    };
  }
  async shuffle(c: Connection, k: Keypair) {
    const t = await program(c)
      .methods.shuffle()
      .accountsPartial({ ...this.accounts(k), oracleQueue: EPHEMERAL_QUEUE })
      .transaction();
    return send(c, t, k, true);
  }
  async scratch(c: Connection, k: Keypair, round: number) {
    const t = await program(c)
      .methods.scratch(round)
      .accountsPartial({
        signer: k.publicKey,
        room: this.room,
        deck: this.deck,
      })
      .transaction();
    return send(c, t, k, true);
  }
  async choose(c: Connection, k: Keypair, round: number, useClutch: boolean) {
    const t = await program(c)
      .methods.choose(round, useClutch)
      .accountsPartial({ signer: k.publicKey, room: this.room, deck: this.deck })
      .transaction();
    return send(c, t, k, true);
  }
  async finish(c: Connection, k: Keypair) {
    const t = await program(c)
      .methods.finish()
      .accountsPartial({ ...this.accounts(k), magicContext: MAGIC_CONTEXT_ID })
      .transaction();
    return send(c, t, k, true);
  }
  async payout(r: State, payer: PublicKey, index: number) {
    if (r.state !== 4) throw Error("Awaiting committed results");
    if (index < 0 || index >= 5 || r.paid & (1 << index)) return null;
    const asset = r.assets[index];
    if (asset < 0 || asset >= 5) throw Error("Invalid revealed stock");
    const mint = stocks[asset];
    const t = tx(350000);
    const targets = r.players.map((owner) => {
      const address = ata(owner, mint);
      t.add(createAssociatedTokenAccountIdempotentInstruction(payer, address, owner, mint));
      return address;
    });
    t.add(await this.baseProgram.methods.distribute(index).accountsPartial({
      room: this.room, bank, vault: this.prizeVaults[asset],
      first: targets[0], second: targets[1], tokenProgram: TOKEN_PROGRAM_ID,
    }).instruction());
    return t;
  }
  async refund(r: State, payer: PublicKey) {
    const first = ata(r.players[0], USDC_MINT);
    return this.baseProgram.methods
      .refund()
      .accountsPartial({
        room: this.room,
        payer,
        bank,
        treasury,
        first,
        second: r.state === 0 ? this.prizeVaults[0] : ata(r.players[1], USDC_MINT),
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .transaction();
  }
}

export async function verify(r: State) {
  const hash = async (label: string, ...parts: number[][]) =>
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new Uint8Array([
          ...new TextEncoder().encode(label),
          ...parts.flatMap((part) => Array.from(part)),
        ]),
      ),
    );
  if (
    hex(Array.from(await hash("1scratch:clutch-deal", r.id, r.randomness))) !==
    hex(r.commitment)
  )
    return false;
  if (r.round !== 5 || r.phase !== 0 || r.clutchUsed & ~3) return false;
  const drawn: number[] = [];
  for (let i = 0; i < 20; i++) {
    const b = await hash("1scratch:clutch-card", r.id, r.randomness, [i]);
    const n = Number(new DataView(b.buffer).getBigUint64(0, true) % 100000n);
    const value =
      n < 62000
        ? 0
        : n < 92000
          ? 1
          : n < 97000
            ? 2
            : n < 99000
              ? 5
              : n < 99900
                ? 10
                : n < 99999
                  ? 100
                  : 1000;
    drawn.push(value);
  }
  const order = [0, 1, 2, 3, 4];
  for (let i = 4; i > 0; i--) {
    const bytes = await hash("1scratch:clutch-asset", r.id, r.randomness, [i]);
    const j = Number(new DataView(bytes.buffer).getBigUint64(0, true) % BigInt(i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let round = 0; round < 5; round++) {
    if (order[round] !== r.assets[round]) return false;
  }
  for (let seat = 0; seat < 2; seat++) {
    const clutchAt = r.clutchAt[seat];
    if (clutchAt !== 255 && (clutchAt < 0 || clutchAt >= 5)) return false;
    if (Boolean(r.clutchUsed & (1 << seat)) !== (clutchAt !== 255)) return false;
  }
  for (let i = 0; i < 10; i++) {
    const selected = r.clutchAt[i % 2] === Math.floor(i / 2);
    if (r.baseCards[i] !== drawn[i] || r.cards[i] !== drawn[selected ? 10 + i : i])
      return false;
  }
  return true;
}
