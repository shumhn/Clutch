# Clutch

**Five cards. One second chance.** Two players open the same sealed stock pack over five rounds. Each can use Clutch once to discard a revealed card for a hidden replacement. The higher final score wins both packs' fixed devnet mock stock-token rewards; a tie keeps each player's own rewards.

[Play locally](http://localhost:3000/clutch) · [Completed devnet matches](docs/CLUTCH_DEVNET_EVIDENCE.md)

## How a match works

1. Connect a Solana devnet wallet and enter with **5 mock USDC**. Challenge a friend with a link or use Quick match. Quick match looks for another person first, then reserves a separately funded House bot if nobody joins.
2. Rip and scratch one sealed card per round. Both players' cards open together. The stock and multiplier come from MagicBlock VRF, with unused draws hidden in a private deck.
3. Keep the card or spend your one Clutch to replace it. Both decisions lock before the next reveal.
4. After five rounds, the program verifies the VRF commitment and distributes fixed quantities of mock stock tokens on Solana devnet. CoinGecko quotes are reference market data, not a score or payout oracle.

The app uses **devnet test tokens**, not company shares or redeemable money. The [deployed Clutch program](https://explorer.solana.com/address/6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL?cluster=devnet) and [devnet evidence](docs/CLUTCH_DEVNET_EVIDENCE.md) show completed human and bot matches. The program is upgradeable and has not undergone a third-party security audit.

## Run locally

Use Node.js 22.x. Install both workspaces and start the web app:

```sh
npm ci
npm --prefix app ci
cp app/.env.example app/.env.local
npm run dev
```

Open [Clutch](http://localhost:3000/clutch). The optional local faucet needs a devnet mint authority key in `FAUCET_KEYPAIR_PATH`. Quick match's House fallback needs a separately funded key in `HOUSE_BOT_KEYPAIR_PATH`. Keep both server-side. CoinGecko reference quotes need `COINGECKO_API_KEY`; the game remains playable if quotes are unavailable. A public HTTPS deployment is needed for a friend to open an invitation from another device.

## Build and verify

```sh
npm run build
npm run test:program
```

The funded devnet scripts are `npm run test:devnet` and `npm run test:bot`. They submit real devnet transactions and require funded test wallets. The code is organized around [the Clutch program](programs/clutch/src/lib.rs), [the chain client](app/lib/clutch-chain.ts), [the game UI](app/app/clutch/page.tsx), and [the House queue](app/lib/house-queue.ts). Fixed mint addresses and CoinGecko IDs live in [Clutch assets](app/lib/clutch-assets.json).

Clutch is the only game in this repository. Earlier programs remain deployed on devnet, but their app routes and source were removed from this workspace. A local archive of their source was kept outside the repo for recovery if needed.
