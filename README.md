# Clutch

**Crack five. Call Clutch. Take both.**

You're down 4–5 in the final round. Your last card is a 1×. You can keep it and lose, or call Clutch and trade it for a hidden card. A 5× replacement flips the score to **8–5**. A 0× puts you further behind. You've got one Clutch for the entire match.

<p align="center">
  <img src="app/public/clutch-art/clutch-pack-blue.png" alt="Blue Clutch card pack" width="150" />
  &nbsp;&nbsp; <strong>VS</strong> &nbsp;&nbsp;
  <img src="app/public/clutch-art/clutch-pack-coral.png" alt="Coral Clutch card pack" width="150" />
</p>

Clutch is a head-to-head, five-round stock-themed card battle on Solana devnet. Play a friend or the House Bot, reveal cards together, and decide when to spend your redraw. The higher final score wins the mock stock-token rewards from both packs. A tie gives each player their own pack.

Clutch is a **devnet demo**. Its mock USDC and mock stock tokens are test assets, not money, shares, or redeemable claims. CoinGecko quotes provide market context; they never choose cards, scores, or payouts.

## Try it

- **[Try live demo](https://clutch-pack.vercel.app/clutch?demo=1)** plays five rounds in your browser without a wallet or on-chain transactions.
- **[Quick match](https://clutch-pack.vercel.app/clutch)** starts an on-chain devnet match against the funded House Bot. Local installs can search for another player for two seconds before offering the House Bot.
- **[Challenge a friend](https://clutch-pack.vercel.app/clutch)** opens a devnet room you can share by link. Both players need funded devnet wallets.

With the guest treasury enabled and funded, **Connect wallet → Play instantly** creates a browser wallet and requests **0.5 devnet SOL and 50 mock USDC** for a new guest. Clearing browser storage loses access to that wallet.

Music starts automatically where the browser allows it. Otherwise, the first interaction starts playback. The header toggle remembers your choice.

## How a match works

1. **Choose a rival.** Challenge a friend by link or use Quick match to play the separately funded House Bot. Each seat enters with 5 **mock** USDC.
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

## Why MagicBlock?

The heart of Clutch is a decision made **before** you see the replacement. MagicBlock gives the game a verifiable shuffle and a private place to play out the five rounds.

| Component | Role in Clutch |
| --- | --- |
| **MagicBlock VRF** | Requests one verifiable random seed per match. The program derives the stock order, ten base cards and ten backups from it. |
| **MagicBlock PER** | Private Ephemeral Rollups run the round instructions on the TEE validator. Private permissions keep the deck and pending Clutch choices hidden during play. |
| **Solana devnet** | Holds entry escrow and settles rewards. After the result is committed, the program recomputes the draws and checks the score before paying mock tokens. |

PER builds on MagicBlock's Ephemeral Rollup execution. Clutch uses the private validator and permission system for its deck. TEE execution remains a trust assumption. See [MagicBlock's PER guide](https://docs.magicblock.gg/pages/private-ephemeral-rollups-pers/how-to-guide/quickstart) and [devnet evidence](docs/CLUTCH_DEVNET_EVIDENCE.md) for the verification scope.

### On-chain proof

| Evidence | Explorer |
| --- | --- |
| Clutch program ID | [6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL](https://explorer.solana.com/address/6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL?cluster=devnet) |
| Human vs. House Bot match | [Match account](https://explorer.solana.com/address/8LxeuL4eC7G271JABToWeGuGw7i1YACjpcVXz4wQsWQZ?cluster=devnet) |
| MagicBlock result commit | [Commit transaction](https://explorer.solana.com/tx/HMEew7sFq7xXRA3jSfvQdHPB6C5v1Bs5rezq1KLaGRKMvg21erTw6rL6Uh3U8t88Ef153GnfUCsaqeR7xRxcr3E?cluster=devnet) |
| Final mock-token payout | [Payout transaction](https://explorer.solana.com/tx/2ZonPfaPGddZsp64qaTar95FRY8omWRMTKjnhEcZuCqtaGnz1izFv4tGzRbctu8XA15qv9cLu3CYn1iLVyUYtnbw?cluster=devnet) |
| Private rollup | [MagicBlock TEE devnet RPC](https://devnet-tee.magicblock.app) · [Private rollup docs](https://docs.magicblock.gg/pages/private-ephemeral-rollups-pers/how-to-guide/quickstart) |

For private rollup receipts, open the match's transaction history and select **MagicBlock**. The private RPC requires authentication. The public Solana links above show base-layer evidence.

## Devnet proof

The [deployed Clutch program](https://explorer.solana.com/address/6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL?cluster=devnet) has completed a [human-vs-human match](https://explorer.solana.com/address/A8oaDvS97E5iTtr1vUPYUu9q5qWC4Vpyw69PQcTC5SkE?cluster=devnet) and a [human-vs-House-bot match](https://explorer.solana.com/address/8LxeuL4eC7G271JABToWeGuGw7i1YACjpcVXz4wQsWQZ?cluster=devnet). See [devnet evidence](docs/CLUTCH_DEVNET_EVIDENCE.md) for transaction links, verification scope, and limitations.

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
| `FAUCET_PUBLIC_KEYPAIR_PATH` | Local path to a funded devnet guest treasury | Local only |
| `FAUCET_PUBLIC_ENABLED`, `FAUCET_PUBLIC_KEYPAIR` | Set the flag to `1` and supply a separate devnet treasury as a server secret | Optional guest grants while funded |
| `FAUCET_LOCAL_ENABLED`, `FAUCET_KEYPAIR_PATH` | Legacy local mint faucet, 0.06 devnet SOL and 100 mock USDC | Disabled |
| `HOUSE_BOT_ENABLED`, `HOUSE_BOT_KEYPAIR_PATH` | Funded local House opponent | Disabled |

Fund the guest treasury with devnet SOL and mock USDC. Only the legacy local faucet needs mock USDC mint authority. The House key must hold its own 5 mock USDC and enough devnet SOL. `app/.env.example` documents the values and local caps.

## Build and test

```sh
npm run build
npm run test:program
```

`npm run test:devnet` and `npm run test:bot` submit real devnet transactions and require funded test wallets. Avoid running them solely to check a UI or documentation edit.

## Deploy on Vercel

The existing Vercel project uses **Root Directory `app`**, **Node.js 22.x**, **Install Command `npm ci`**, and **Build Command `npm run build`**. Set `COINGECKO_API_KEY` as a server-side project variable to display reference quotes. Set `NEXT_PUBLIC_QUICK_MATCH_BACKEND` in the Vercel project to the URL of the Render service. Vercel forwards the two Quick match API routes to Render, where the existing bot process runs with a server-only devnet key. Wallets and guest funding remain on the Vercel origin. Render Free can take about a minute to wake after idle time.

### Keep Render warm with Cloudflare Cron

The [scheduled Worker](workers/render-warmup/wrangler.jsonc) sends a read-only request to the House Bot status endpoint on Render every 12 minutes, leaving three minutes before Render's idle timeout. Deploy the standalone Worker with `npx wrangler deploy --config workers/render-warmup/wrangler.jsonc`.

Running continuously uses up to 744 of the 750 monthly Free instance hours shared by all services in a Render workspace. Check the [Render Free limits](https://render.com/docs/free#monthly-usage-limits) before enabling it around the clock in a shared workspace. To pause the schedule, set `crons` to `[]` and redeploy the Worker.

## Repository map

| Path | Role |
| --- | --- |
| [`programs/clutch/src/lib.rs`](programs/clutch/src/lib.rs) | Anchor game, MagicBlock delegation/VRF, settlement |
| [`app/lib/clutch-chain.ts`](app/lib/clutch-chain.ts) | Client transactions, private ER routing, verification |
| [`app/app/clutch/ClutchExperience.tsx`](app/app/clutch/ClutchExperience.tsx) | Arena and battle flow |
| [`app/app/clutch/room/[id]/page.tsx`](app/app/clutch/room/%5Bid%5D/page.tsx) | Shareable battle room |
| [`app/lib/house-queue.ts`](app/lib/house-queue.ts) | Local House reservation |
| [`app/lib/clutch-assets.json`](app/lib/clutch-assets.json) | Fixed token mints and CoinGecko IDs |

Clutch is the only game in this repository. Earlier game routes and source were removed; their old devnet programs may still exist independently of this codebase.
