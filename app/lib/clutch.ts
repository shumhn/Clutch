import assets from "./clutch-assets.json";

// Fixed stock order for the deployed Clutch bank. Keep this in sync with the
// program and its funded devnet vaults; display names and CoinGecko IDs are UI data.
export const clutchAssets = assets;

export type Pair<T> = [T, T];
export function score(cards: number[]) {
  const totals: Pair<number> = [0, 0];
  for (let i = 0; i < 5; i++) {
    totals[0] += cards[2 * i] || 0;
    totals[1] += cards[2 * i + 1] || 0;
  }
  const winner = totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1;
  const awards: Pair<number>[] = Array.from({ length: 5 }, (_, i) => {
    const a = cards[2 * i] || 0;
    const b = cards[2 * i + 1] || 0;
    return winner === null ? [a, b] : winner === 0 ? [a + b, 0] : [0, a + b];
  });
  return { totals, winner, awards };
}
