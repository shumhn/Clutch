# Clutch

**Crack five. Call Clutch. Take both.** Clutch is a one-on-one, five-round stock-themed pack battle on Solana devnet. Two players each open a five-card pack. Once per match, each may discard a revealed card for a hidden replacement. The higher final score wins the mock stock-token rewards from both packs; on a tie, each keeps their own pack.

Clutch is a **devnet demo**. Its mock USDC and mock stock tokens are test assets, not money, shares, or redeemable claims. CoinGecko quotes provide market context; they never choose cards, scores, or payouts.

## Try it

Run the [local app](http://localhost:3000/clutch) for the full funded test flow, or use **Try live demo** on the deployed site to explore the game without a wallet. The local faucet can grant a new guest wallet 100 mock USDC and 0.06 devnet SOL from a capped test budget. A browser guest wallet is stored in that browser only; clearing browser storage loses access to it.

The public Vercel site shows the app and wallet-free live demo. Its **on-chain friend challenge** requires two wallets already funded with this project's mock USDC and devnet SOL. The local faucet and funded House bot are intentionally disabled on public hosts. Quick match currently needs the local process and is **not a reliable public Vercel flow**: its in-memory queue and spawned bot worker are not durable serverless infrastructure. We do not present the public demo as a completed paid match.

## How a match works

1. **Choose a rival.** Challenge a friend by link, or use local Quick match. Quick match searches for a person for two seconds, then reserves a separately funded House bot if none appears. Each seat enters with 5 **mock** USDC.
2. **Open five cards.** Both players rip and scratch one card per round. One MagicBlock VRF seed determines the stock order, base cards, and sealed replacement cards. The unused draws remain private during play.
3. **Make one decision.** Keep your revealed card or spend your single **Clutch** to replace it. Both seats lock choices before the replacement is shown. The discarded card cannot return.
4. **Verify and settle.** The program checks the committed VRF seed and Clutch choices, calculates the final score, and pays each fixed mock stock-token prize on Solana devnet. A tie preserves each player's own prizes.

```mermaid
flowchart LR
    A[Players stake mock USDC on Solana] --> B[Delegate match and private deck to MagicBlock ER]
    B --> C[MagicBlock VRF seals all draws]
    C --> D[Five rounds: scratch, Keep or one Clutch]
    D --> E[Commit result and verify on Solana]
    E --> F[Pay mock stock-token prizes]
```

The private deck uses a MagicBlock TEE validator and private permission. The public match initially holds a seed commitment, not every future draw. The client authenticates the delegated validator, and the base-chain program independently replays the committed seed before payout. **TEE execution is a trust assumption**; public replay alone does not prove every private instruction. The deployed program is upgradeable and has not had a third-party audit.

## Devnet proof

The [deployed Clutch program](https://explorer.solana.com/address/6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL?cluster=devnet) has completed a [human-vs-human match](https://explorer.solana.com/address/A8oaDvS97E5iTtr1vUPYUu9q5qWC4Vpyw69PQcTC5SkE?cluster=devnet) and a [human-vs-House-bot match](https://explorer.solana.com/address/8LxeuL4eC7G271JABToWeGuGw7i1YACjpcVXz4wQsWQZ?cluster=devnet). See [devnet evidence](docs/CLUTCH_DEVNET_EVIDENCE.md) for transaction links, verification scope, and limitations. The [pitch deck](pitch-deck/clutch-pitch.html) includes clickable delegation and payout receipts.

## Run locally

Use Node.js **22.x**. From the repository root:

```sh
npm ci
npm --prefix app ci
cp app/.env.example app/.env.local
npm run dev
```

Open <http://localhost:3000/clutch>. The default devnet RPC is `https://rpc.magicblock.app/devnet`. The app can show the wallet-free demo without any key. To fund guest wallets and run the local House bot, configure **separate server-side devnet keys** in `app/.env.local`. Never commit them.

| Variable | Purpose | Public Vercel site |
| --- | --- | --- |
| `NEXT_PUBLIC_BASE_RPC` | Browser-visible Solana devnet RPC | Optional; defaults to MagicBlock devnet RPC |
| `BASE_RPC` | Server-side Solana devnet RPC | Optional |
| `COINGECKO_API_KEY` | Server-only reference market quotes | Optional; unavailable state is shown without it |
| `FAUCET_LOCAL_ENABLED`, `FAUCET_KEYPAIR_PATH` | Capped local guest funding | Disabled |
| `HOUSE_BOT_ENABLED`, `HOUSE_BOT_KEYPAIR_PATH` | Funded local House opponent | Disabled |

The local funding key must control the mock USDC mint and hold devnet SOL. The House key must hold its own 5 mock USDC and enough devnet SOL. `app/.env.example` documents the values and local caps.

## Build and test

```sh
npm run build
npm run test:program
```

`npm run test:devnet` and `npm run test:bot` submit real devnet transactions and require funded test wallets. Avoid running them solely to check a UI or documentation edit.

## Deploy on Vercel

The existing Vercel project uses **Root Directory `app`**, **Node.js 22.x**, **Install Command `npm ci`**, and **Build Command `npm run build`**. Set `COINGECKO_API_KEY` as a server-side project variable to display reference quotes. Keep local faucet and bot keys off Vercel. A durable shared queue and separate long-running bot worker are required before public Quick match can make the same claim as the local demo.

## Repository map

| Path | Role |
| --- | --- |
| [`programs/clutch/src/lib.rs`](programs/clutch/src/lib.rs) | Anchor game, MagicBlock delegation/VRF, settlement |
| [`app/lib/clutch-chain.ts`](app/lib/clutch-chain.ts) | Client transactions, private ER routing, verification |
| [`app/app/clutch/ClutchExperience.tsx`](app/app/clutch/ClutchExperience.tsx) | Arena and battle flow |
| [`app/app/clutch/room/[id]/page.tsx`](app/app/clutch/room/%5Bid%5D/page.tsx) | Shareable battle room |
| [`app/lib/house-queue.ts`](app/lib/house-queue.ts) | Local House reservation |
| [`app/lib/clutch-assets.json`](app/lib/clutch-assets.json) | Fixed token mints and CoinGecko IDs |
| [`pitch-deck/`](pitch-deck/README.md) | Self-contained 80-second HTML pitch |

Clutch is the only game in this repository. Earlier game routes and source were removed; their old devnet programs may still exist independently of this codebase.
