# Clutch pitch deck

The five-slide, 80-second pitch starts with MagicBlock (0–25 seconds), then covers the game, players, market context and business opportunity. Slide six is a clickable technical appendix for judges. Press **N** for the timed speaker script, **←/→** to navigate and **P** to print.

Open `clutch-pitch.html` directly in a browser. The generated HTML embeds its fonts and artwork, so it also works offline. The build also copies it to `app/public/clutch-pitch.html`, making it available at `/clutch-pitch.html` on the deployed site. To rebuild it after editing `clutch-pitch.template.html`:

```sh
python3 pitch-deck/build.py
```

The deck describes the current product as a **Solana devnet demo with mock tokens**. It makes no claims of users, revenue, real stock ownership or audited security. The $2.71B figure is an adjacent tokenized-stock market signal from [CoinGecko's November 2026 report](https://www.coingecko.com/en/api/reports/tokenized-stocks-nov-2026), not Clutch's addressable market size. The appendix links to Solana devnet delegation and payout transactions, the program source and a completed match account. Technical details and limits are recorded in `docs/CLUTCH_DEVNET_EVIDENCE.md`.

The stage scaling pattern and `viewport-base.css` are adapted from [frontend-slides](https://github.com/zarazhangrui/frontend-slides) under its MIT license (`frontend-slides-LICENSE`). Outfit and DM Mono are distributed under the accompanying OFL licenses in `fonts/`. Clutch's Bartle font and pack art come from this project.
