type RoundCards = {
  round: number;
  cards: readonly number[];
  baseCards: readonly number[];
  clutchAt: readonly number[];
  assets: readonly number[];
};

export type ClutchRedraw = {
  seat: 0 | 1;
  round: number;
  asset: number;
  before: number;
  after: number;
};

export function completedClutchRedraws(state: RoundCards, previousRound: number): ClutchRedraw[] {
  const redraws: ClutchRedraw[] = [];
  for (const seat of [0, 1] as const) {
    const round = state.clutchAt[seat];
    if (!(round >= previousRound && round < state.round && round < 5)) continue;
    const index = round * 2 + seat;
    const before = state.baseCards[index];
    const after = state.cards[index];
    if (before === undefined || after === undefined) continue;
    redraws.push({ seat, round: round + 1, asset: state.assets[round], before, after });
  }
  return redraws.sort((a, b) => a.round - b.round);
}
