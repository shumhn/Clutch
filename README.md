# Clutch

**Crack five. Call Clutch. Take both.** Clutch is a one-on-one, five-round stock-themed pack battle on Solana devnet. Two players each open a five-card pack. Once per match, each may discard a revealed card for a hidden replacement. The higher final score wins the mock stock-token rewards from both packs; on a tie, each keeps their own pack.

Clutch is a **devnet demo**. Its mock USDC and mock stock tokens are test assets, not money, shares, or redeemable claims. CoinGecko quotes provide market context; they never choose cards, scores, or payouts.

## Try it

- **[Try live demo](https://clutch-pack.vercel.app/clutch?demo=1)** plays five rounds in your browser without a wallet or on-chain transactions.
- **[Quick match](http://localhost:3000/clutch)** runs locally. It searches for a player for two seconds, then tries the funded House Bot. The in-memory queue and bot worker require a persistent server, so the public site leads with the demo.
- **[Challenge a friend](https://clutch-pack.vercel.app/clutch)** opens a devnet room you can share by link. Both players need funded devnet wallets.

With the guest treasury enabled and funded, **Connect wallet → Play instantly** creates a browser wallet and requests **0.5 devnet SOL and 50 mock USDC** for a new guest. Clearing browser storage loses access to that wallet.

Music starts automatically where the browser allows it. Otherwise, the first interaction starts playback. The header toggle remembers your choice.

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

## How MagicBlock is used

The [Rust program](programs/clutch/Cargo.toml) and [web client](app/package.json) use version 0.18.2 of their respective MagicBlock rollup SDKs. Solana handles entry escrow and final payouts. MagicBlock runs the five rounds.

| Feature | Where in code | What it does |
| --- | --- | --- |
| **Private Ephemeral Rollup (Delegation)** | `route` ([`lib.rs:259-274`](programs/clutch/src/lib.rs#L259-L274)) | After both players fund 5 mock USDC, `delegate_room` and `delegate_deck` move `MatchRoom` and `Deck` to MagicBlock's devnet TEE validator (`MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo`) so all 5 rounds run off the base layer with session keys. |
| **Private Permissions (TEE Secrecy)** | `shuffle` ([`lib.rs:276-295`](programs/clutch/src/lib.rs#L276-L295)), [`clutch-chain.ts:159-171`](app/lib/clutch-chain.ts#L159-L171) | `CreateEphemeralPermissionCpi` locks `Deck` with `is_private: true, members: []` so unrevealed draws and opponent Clutch choices stay hidden. The client checks `verifyTeeRpcIntegrity` and authenticates via `getAuthToken` against `https://devnet-tee.magicblock.app`. |
| **Verifiable Randomness (VRF)** | `shuffle` → `dealt` ([`lib.rs:298-331`](programs/clutch/src/lib.rs#L298-L331)) | `create_request_randomness_ix_const` + `invoke_signed_vrf` request one seed from MagicBlock's ephemeral VRF queue. The `dealt` callback keeps the seed inside private `Deck` and writes only its SHA-256 `commitment` to `MatchRoom`. One seed deterministically produces the 5 stock positions, 10 base cards, and 10 replacement cards. |
| **Commit & Undelegate** | `finish` ([`lib.rs:399-434`](programs/clutch/src/lib.rs#L399-L434)) → `distribute` ([`lib.rs:436-440`](programs/clutch/src/lib.rs#L436-L440)) | After round 5, `CloseEphemeralPermissionCpi` closes the permission, clears the private deck, reveals the seed on `MatchRoom`, and calls `MagicIntentBundleBuilder::commit_and_undelegate`. Base-layer Solana independently verifies the commitment and Clutch choices before paying each mock stock-token prize. |

After a settled match or refund, open the transaction history in the room. Switch between Solana and MagicBlock to inspect signatures. The UI distinguishes confirmed transactions, failed attempts and locally saved receipts that could not be verified.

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
