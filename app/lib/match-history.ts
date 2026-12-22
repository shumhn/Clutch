import {
  Keypair, PublicKey, SolanaJSONRPCError, SystemProgram,
  type ConfirmedSignatureInfo, type Connection, type VersionedTransactionResponse,
} from "@solana/web3.js";
import { Match, PID, privateConnection, type State } from "./clutch-chain";
import idl from "./clutch.json";

export type Network = "Solana" | "MagicBlock";
export type Receipt = {
  signature: string;
  label: string;
  slot?: number;
  status: "Failed" | "Confirmed" | "Unverified";
  error?: string;
};

const names: Record<string, string> = {
  open: "Open room", open_v2: "Open room", join: "Join match", route: "Delegate packs",
  shuffle: "Request shuffle", dealt: "VRF deal", finish: "Commit result",
  process_undelegation: "Return to Solana", refund: "Refund entries",
};

function describe(tx: VersionedTransactionResponse, state: State, sessionOnly: boolean) {
  const msg = tx.transaction.message;
  const keys = msg.staticAccountKeys;
  const seat = state.sessions.findIndex(key => key.equals(keys[0]));
  const actor = seat >= 0 ? seat : state.players.findIndex(key => key.equals(keys[0]));
  const suffix = actor < 0 ? "" : " · P" + (actor + 1);
  for (const ix of msg.compiledInstructions) {
    const program = keys[ix.programIdIndex];
    if (!program) continue;
    if (sessionOnly) {
      // Session keys are per match. Exclude unrelated transfers to or from them.
      if (program?.equals(SystemProgram.programId) && ix.data.length === 12 &&
          ix.data[0] === 2 && seat >= 0 && ix.accountKeyIndexes[0] === 0 &&
          keys[ix.accountKeyIndexes[1]]?.equals(state.players[seat]))
        return "Return session SOL" + suffix;
      if (program?.toBase58().startsWith("MagicRoot")) return "Session sync";
      continue;
    }
    if (!program?.equals(PID)) continue;
    const op = idl.instructions.find(i => i.discriminator.every((b, j) => ix.data[j] === b))?.name;
    if (!op) continue;
    const round = ix.data[8] + 1;
    if (op === "distribute") return "Payout · Round " + round;
    if (op === "scratch" || op === "choose") {
      const move = op === "scratch" ? "Scratch" : ix.data[9] ? "Clutch" : "Keep";
      return move + " · R" + round + suffix;
    }
    return (names[op] || "Match update") + suffix;
  }
  if (sessionOnly) return null;
  return tx.meta?.logMessages?.some(line => line.includes("Instruction: Dealt"))
    ? "VRF deal" : "Room sync";
}

export function savedReceipts(id: string, network: Network): Receipt[] {
  try {
    const saved = JSON.parse(localStorage.getItem("clutch-receipts-" + id) || "{}");
    return Object.entries(saved).flatMap(([name, signature]) => {
      const rollup = /^(scratch|keep|clutch|timeout-|shuffle|finish)/i.test(name);
      if ((network === "MagicBlock") !== rollup || typeof signature !== "string" ||
          !/^[1-9A-HJ-NP-Za-km-z]{85,88}$/.test(signature)) return [];
      return [{ label: name, signature, status: "Unverified" as const }];
    });
  } catch { return []; }
}

export async function fetchHistory(
  base: Connection, id: string, state: State, network: Network,
  signal: AbortSignal, update: (rows: Receipt[]) => void,
) {
  const match = new Match(base, id);
  // Read settled history without asking the user to sign or retaining a game key.
  const rpc = network === "Solana" ? base : await privateConnection(Keypair.generate());
  const found = new Map<string, ConfirmedSignatureInfo>();
  const direct = new Set<string>();
  const rows = new Map(savedReceipts(id, network).map(row => [row.signature, row]));
  const sessions = state.sessions.filter(key => !key.equals(PublicKey.default));
  let incomplete = false;
  const publish = () => {
    signal.throwIfAborted();
    update([...rows.values()].sort((a, b) => (b.slot ?? 0) - (a.slot ?? 0)));
  };
  await Promise.all([match.room, match.deck, ...sessions].map(async (address, index) => {
    try {
      let before: string | undefined;
      // A match normally has under 50 signatures. Bound reads on arbitrary session addresses.
      for (let page = 0; page < 5; page++) {
        signal.throwIfAborted();
        const batch: ConfirmedSignatureInfo[] = await rpc.getSignaturesForAddress(
          address, { before, limit: 100 }, "confirmed",
        );
        for (const row of batch) {
          found.set(row.signature, row);
          if (index < 2) direct.add(row.signature);
        }
        if (batch.length < 100) return;
        before = batch[batch.length - 1].signature;
      }
      incomplete = true;
    } catch { incomplete = true; }
  }));
  signal.throwIfAborted();
  for (const { signature, slot, err } of found.values()) {
    if (!direct.has(signature)) continue;
    rows.set(signature, {
      signature, slot, label: rows.get(signature)?.label || "Match transaction",
      status: err ? "Failed" : "Confirmed", error: err ? JSON.stringify(err) : undefined,
    });
  }
  publish();
  // The private RPC accepts individual transaction requests, not JSON batches.
  const queue = Array.from(found.values());
  const worker = async () => {
    while (queue.length) {
      signal.throwIfAborted();
      const { signature, slot, err } = queue.shift()!;
      try {
        const tx = await rpc.getTransaction(signature, {
          maxSupportedTransactionVersion: 0, commitment: "confirmed",
        });
        if (!tx) { incomplete = true; continue; }
        const label = describe(tx, state, !direct.has(signature));
        if (label) rows.set(signature, {
          signature, slot, label, status: err ? "Failed" : "Confirmed",
          error: err ? JSON.stringify(err) : undefined,
        });
      } catch (error) {
        // web3.js v1 cannot decode newer transaction versions. Their signature,
        // slot and outcome are still available from getSignaturesForAddress.
        if (direct.has(signature) && error instanceof SolanaJSONRPCError && error.code === -32015)
          rows.get(signature)!.label = "Match transaction · see Explorer";
        else incomplete = true;
      }
      if (queue.length % 5 === 0) publish();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  publish();
  return incomplete || (!direct.size && (network === "Solana" || state.state === 5)) ||
    [...rows.values()].some(row => row.slot === undefined);
}
