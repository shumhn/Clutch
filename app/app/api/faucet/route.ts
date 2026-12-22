/** Devnet starter funds. Public grants come from a finite server-side treasury. */
import { NextRequest, NextResponse } from "next/server";
import { readFile, writeFile, mkdir, rmdir, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountInstruction, createTransferCheckedInstruction,
  getAccount, getAssociatedTokenAddressSync, getMint,
  getOrCreateAssociatedTokenAccount, mintTo, TokenAccountNotFoundError,
} from "@solana/spl-token";
import { USDC_MINT } from "@/lib/consts";

export const runtime = "nodejs";
const RPC = process.env.BASE_RPC ?? "https://rpc.magicblock.app/devnet";
const SOL_DROP = 60_000_000;
const USDC_DROP = 100_000_000n;
const PUBLIC_SOL_DROP = 500_000_000;
const PUBLIC_USDC_DROP = 50_000_000n;
const MIN_SOL = 50_000_000;
const MIN_USDC = 5_000_000n;
const MAX_SOL_SPEND = 600_000_000;
const ledgerFile = join(process.cwd(), ".faucet-ledger.json");
const lockDir = ledgerFile + ".lock";
type Grant = { sol: number; usdc: number };
type Ledger = { spentLamports: number; wallets: Record<string, Grant> };

function local(req: NextRequest) {
  const host = req.headers.get("host")?.split(":")[0];
  return host === "127.0.0.1" || host === "localhost";
}
function oneTimeGuestFunding(req: NextRequest) {
  return (process.env.FAUCET_PUBLIC_ENABLED === "1" && !!process.env.FAUCET_PUBLIC_KEYPAIR) ||
    (local(req) && !!process.env.FAUCET_PUBLIC_KEYPAIR_PATH);
}
function enabled(req: NextRequest) {
  return (local(req) && process.env.FAUCET_LOCAL_ENABLED === "1" &&
    !!(process.env.FAUCET_KEYPAIR_PATH || process.env.FAUCET_KEYPAIR)) ||
    oneTimeGuestFunding(req);
}
function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}
async function signer() {
  const raw = process.env.FAUCET_KEYPAIR_PATH
    ? await readFile(process.env.FAUCET_KEYPAIR_PATH, "utf8")
    : process.env.FAUCET_KEYPAIR;
  if (!raw) throw Error("Funding key unavailable.");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
}
async function publicSigner() {
  const raw = process.env.FAUCET_PUBLIC_KEYPAIR ??
    (process.env.FAUCET_PUBLIC_KEYPAIR_PATH
      ? await readFile(process.env.FAUCET_PUBLIC_KEYPAIR_PATH, "utf8")
      : null);
  if (!raw) throw Error("Guest funding is unavailable.");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
}

/** The finite treasury, rather than a mint authority, funds public guests once. */
async function fundPublic(owner: PublicKey) {
  const treasury = await publicSigner();
  const connection = new Connection(RPC, "confirmed");
  if ((await connection.getGenesisHash()) !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG")
    throw Error("Guest funding requires Solana devnet.");
  const mint = await getMint(connection, USDC_MINT);
  if (mint.decimals !== 6) throw Error("The mock token mint has changed.");
  const guestAta = getAssociatedTokenAddressSync(USDC_MINT, owner);
  const [sol, guestTokens] = await Promise.all([
    connection.getBalance(owner),
    getAccount(connection, guestAta).catch((error) => {
      if (error instanceof TokenAccountNotFoundError) return null;
      throw error;
    }),
  ]);
  // An ATA remains after its balance is spent, so the same wallet cannot claim twice.
  if (guestTokens) {
    if (sol >= MIN_SOL && guestTokens.amount >= MIN_USDC)
      return { ok: true, sol: sol / LAMPORTS_PER_SOL, mockUsdc: Number(guestTokens.amount) / 1e6, solSig: null, usdcSig: null };
    throw Error("This guest wallet has already received its starter funds.");
  }
  const sourceAta = getAssociatedTokenAddressSync(USDC_MINT, treasury.publicKey);
  const [source, reserve] = await Promise.all([
    getAccount(connection, sourceAta), connection.getBalance(treasury.publicKey),
  ]);
  if (source.amount < PUBLIC_USDC_DROP || reserve < PUBLIC_SOL_DROP + 20_000_000)
    throw Error("Guest starter funds are temporarily exhausted.");
  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: treasury.publicKey, toPubkey: owner, lamports: PUBLIC_SOL_DROP }),
    // Non-idempotent creation also prevents simultaneous requests from funding twice.
    createAssociatedTokenAccountInstruction(treasury.publicKey, guestAta, owner, USDC_MINT),
    createTransferCheckedInstruction(sourceAta, USDC_MINT, guestAta, treasury.publicKey, PUBLIC_USDC_DROP, 6),
  );
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = treasury.publicKey;
  tx.recentBlockhash = latest.blockhash;
  tx.sign(treasury);
  const signature = await connection.sendRawTransaction(tx.serialize());
  const result = await connection.confirmTransaction({ signature, ...latest }, "confirmed");
  if (result.value.err) throw Error("Guest funding transaction failed.");
  return { ok: true, sol: (await connection.getBalance(owner)) / LAMPORTS_PER_SOL,
    mockUsdc: Number((await getAccount(connection, guestAta)).amount) / 1e6,
    solSig: signature, usdcSig: signature };
}
async function readLedger(): Promise<Ledger> {
  try {
    return JSON.parse(await readFile(ledgerFile, "utf8")) as Ledger;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { spentLamports: 0, wallets: {} };
  }
}
async function lock() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      await mkdir(lockDir);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const age = await stat(lockDir).then((s) => Date.now() - s.mtimeMs).catch(() => 0);
      if (age > 120_000) {
        await rmdir(lockDir).catch(() => {});
        continue;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw Error("Funding is busy. Try again in a few seconds.");
}

export async function GET(req: NextRequest) {
  const oneTime = oneTimeGuestFunding(req);
  return NextResponse.json(
    { enabled: enabled(req), network: "devnet", sol: oneTime ? 0.5 : 0.06,
      mockUsdc: oneTime ? 50 : 100, repeatable: !oneTime && local(req) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  if (!enabled(req)) return fail("Devnet starter funds are unavailable on this server.", 503);
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!host || !origin || (origin !== `http://${host}` && origin !== `https://${host}`))
    return fail("Open Clutch in this browser to request devnet funds.", 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return fail("Expected JSON.", 415);
  let owner: PublicKey;
  try {
    const body = await req.json();
    owner = new PublicKey(body.address);
    if (!PublicKey.isOnCurve(owner.toBytes())) throw Error();
  } catch {
    return fail("Invalid wallet address.", 400);
  }

  if (oneTimeGuestFunding(req)) {
    try {
      return NextResponse.json(await fundPublic(owner), { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return fail(error instanceof Error ? error.message.slice(0, 120) : "Guest funding failed.", 503);
    }
  }

  try {
    await lock();
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Funding is busy.", 503);
  }
  try {
    const authority = await signer();
    const connection = new Connection(RPC, "confirmed");
    if ((await connection.getGenesisHash()) !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG")
      throw Error("Funding requires Solana devnet.");
    const mint = await getMint(connection, USDC_MINT);
    if (!mint.mintAuthority?.equals(authority.publicKey) || mint.decimals !== 6)
      throw Error("The local funding key is not the mock USDC mint authority.");
    const id = owner.toBase58();
    const ledger = await readLedger();
    const grant = (ledger.wallets[id] ??= { sol: 0, usdc: 0 });
    const beforeSol = await connection.getBalance(owner);
    const ata = getAssociatedTokenAddressSync(USDC_MINT, owner);
    const beforeUsdc = await getAccount(connection, ata).then((a) => a.amount).catch(() => 0n);
    let solSig: string | null = null;
    let usdcSig: string | null = null;

    if (beforeSol < MIN_SOL && grant.sol < 2 && ledger.spentLamports + SOL_DROP <= MAX_SOL_SPEND) {
      if ((await connection.getBalance(authority.publicKey)) < LAMPORTS_PER_SOL / 2 + SOL_DROP)
        throw Error("The local devnet SOL reserve is low.");
      const tx = new Transaction().add(SystemProgram.transfer({
        fromPubkey: authority.publicKey, toPubkey: owner, lamports: SOL_DROP,
      }));
      const latest = await connection.getLatestBlockhash();
      tx.feePayer = authority.publicKey;
      tx.recentBlockhash = latest.blockhash;
      tx.sign(authority);
      solSig = await connection.sendRawTransaction(tx.serialize());
      const result = await connection.confirmTransaction({ signature: solSig, ...latest }, "confirmed");
      if (result.value.err) throw Error("Devnet SOL transfer failed.");
      grant.sol++;
      ledger.spentLamports += SOL_DROP;
      await writeFile(ledgerFile, JSON.stringify(ledger));
    }
    if (beforeUsdc < MIN_USDC && grant.usdc < 2) {
      const account = await getOrCreateAssociatedTokenAccount(connection, authority, USDC_MINT, owner);
      usdcSig = await mintTo(connection, authority, USDC_MINT, account.address, authority, USDC_DROP);
      grant.usdc++;
      await writeFile(ledgerFile, JSON.stringify(ledger));
    }
    const sol = await connection.getBalance(owner);
    const mockUsdc = await getAccount(connection, ata).then((a) => Number(a.amount) / 1e6).catch(() => 0);
    if (sol < MIN_SOL || mockUsdc < 5)
      return fail("The local demo funding limit is reached for this wallet.", 429);
    return NextResponse.json({ ok: true, sol: sol / LAMPORTS_PER_SOL, mockUsdc, solSig, usdcSig },
      { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return fail(error instanceof Error ? error.message.slice(0, 120) : "Funding failed.", 500);
  } finally {
    await rmdir(lockDir).catch(() => {});
  }
}
