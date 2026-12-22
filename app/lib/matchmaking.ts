export const SEARCH_MS = 2_000;

export type Pairing = {
  match: string;
  host: boolean;
  bot: boolean;
  rival?: string;
};
