export const CLUTCH_ODDS_V2 = 1 << 7;
export const DRAW_BUCKETS = 100_000;

const packTable = [
  { multiplier: 0, weight: 62_000 },
  { multiplier: 1, weight: 30_000 },
  { multiplier: 2, weight: 5_000 },
  { multiplier: 5, weight: 2_000 },
  { multiplier: 10, weight: 900 },
  { multiplier: 100, weight: 99 },
  { multiplier: 1_000, weight: 1 },
] as const;

export const clutchTable = [
  { multiplier: 0, weight: 25_000 },
  { multiplier: 1, weight: 45_000 },
  { multiplier: 2, weight: 25_000 },
  { multiplier: 5, weight: 5_000 },
] as const;

export function cardMultiplier(roll: number, clutch: boolean) {
  let end = 0;
  for (const { multiplier, weight } of clutch ? clutchTable : packTable) {
    end += weight;
    if (roll < end) return multiplier;
  }
  throw new RangeError("Card roll is outside the draw table.");
}

export const percent = (weight: number) => weight / (DRAW_BUCKETS / 100) + "%";
