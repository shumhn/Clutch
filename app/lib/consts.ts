import { PublicKey } from "@solana/web3.js";

/** Solana devnet endpoints and mints used by the deployed Clutch game. */
export const BASE_RPC =
  process.env.NEXT_PUBLIC_BASE_RPC ?? "https://rpc.magicblock.app/devnet";
export const EPHEMERAL_QUEUE = new PublicKey(
  "5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc",
);
export const USDC_MINT = new PublicKey(
  "QuF6eYfFbrxNk2CSWwKRAePR76eBXtUrNoPT6u4Y815",
);
