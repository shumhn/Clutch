/**
 * Holo-cards design tokens adapted from ripStokx (stockx) for Clutch.
 * #0D0B14 ground, #1B1726 surface, #F2EFFA card stock, #9DF3FF accent,
 * one hue per rarity. Type: Bricolage Grotesque (display) + Space Mono (numbers).
 */

export const colors = {
  ink: "#0D0B14",
  surface: "#1B1726",
  surfaceHi: "#241F33",
  line: "#2A2539",
  lineHi: "#3A3350",
  text: "#F2EFFA",
  textDim: "#A9A3BC",
  textSoft: "#C9C2E6",
  card: "#F2EFFA",
  cardInk: "#171320",
  accent: "#9DF3FF",
  money: "#9DF3FF",
  pink: "#FF6EC7",
  purple: "#B18CFF",
  gold: "#FFD84D", // Reserved strictly for 1,000x Grail
  danger: "#FF8A7A",
  warn: "#FFB547",
  foil: "#1A1626",
  foilHi: "#2A2438",
} as const;

export type TierKey =
  | "dust"
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "mythic"
  | "grail";

export const TIER_KEYS: TierKey[] = [
  "dust",
  "common",
  "uncommon",
  "rare",
  "epic",
  "mythic",
  "grail",
];

export type TierStyle = {
  key: TierKey;
  label: string;
  mult: number;
  odds: string;
  color: string;
  glow: string;
  symbol: string;
  fx: "none" | "glow" | "burst" | "shake" | "jackpot";
};

/** Exact Clutch on-chain draw odds & multiplier tiers (programs/clutch/src/lib.rs). */
export const TIERS: Record<TierKey, TierStyle> = {
  dust: {
    key: "dust",
    label: "Dust",
    mult: 0,
    odds: "62%",
    color: "#8F88A6",
    glow: "#6F6A80",
    symbol: "leaf",
    fx: "none",
  },
  common: {
    key: "common",
    label: "Common",
    mult: 1,
    odds: "30%",
    color: "#B4AEC6",
    glow: "#8D879F",
    symbol: "coin",
    fx: "glow",
  },
  uncommon: {
    key: "uncommon",
    label: "Uncommon",
    mult: 2,
    odds: "5%",
    color: "#7BD88F",
    glow: "#3E8F55",
    symbol: "sparkle",
    fx: "burst",
  },
  rare: {
    key: "rare",
    label: "Rare",
    mult: 5,
    odds: "2%",
    color: "#4FC3F7",
    glow: "#2596CE",
    symbol: "star",
    fx: "burst",
  },
  epic: {
    key: "epic",
    label: "Epic",
    mult: 10,
    odds: "0.9%",
    color: "#B18CFF",
    glow: "#7B4DFF",
    symbol: "gem",
    fx: "burst",
  },
  mythic: {
    key: "mythic",
    label: "Mythic",
    mult: 100,
    odds: "0.099%",
    color: "#FF5C8A",
    glow: "#E0356A",
    symbol: "rocket",
    fx: "shake",
  },
  grail: {
    key: "grail",
    label: "Grail",
    mult: 1000,
    odds: "0.001%",
    color: "#FFD84D",
    glow: "#C99A1A",
    symbol: "bull",
    fx: "jackpot",
  },
};

export function tierByMultiplier(m: number): TierStyle {
  if (m >= 1000) return TIERS.grail;
  if (m >= 100) return TIERS.mythic;
  if (m >= 10) return TIERS.epic;
  if (m >= 5) return TIERS.rare;
  if (m >= 2) return TIERS.uncommon;
  if (m >= 1) return TIERS.common;
  return TIERS.dust;
}

export type Splash = {
  bg: string;
  word: string;
  size: number;
  glow: number;
  rings: number;
  shards?: boolean;
  warp?: string[];
  rays?: { count: number; opacity: number };
  embers?: string[];
  prism?: boolean;
  sparkle?: boolean;
  blackout?: boolean;
};

const MYTHIC_PRISM = ["#FF5C8A", "#FEFF9C", "#7AFCFF", "#B28DFF"];
export const SPLASH: Partial<Record<TierKey, Splash>> = {
  rare: {
    bg: "#07161F",
    word: "#F2EFFA",
    size: 92,
    glow: 0.55,
    rings: 3,
    shards: true,
  },
  epic: {
    bg: "#0E0820",
    word: "#F2EFFA",
    size: 100,
    glow: 0.6,
    rings: 3,
    shards: true,
    warp: ["#FFFFFF", "#C9B8FF", "#9DF3FF"],
  },
  mythic: {
    bg: "#1A0612",
    word: "#FFFFFF",
    size: 92,
    glow: 0.5,
    rings: 3,
    shards: true,
    warp: MYTHIC_PRISM,
    prism: true,
  },
  grail: {
    bg: "#0A0700",
    word: "#FFD84D",
    size: 104,
    glow: 0.65,
    rings: 4,
    shards: true,
    rays: { count: 30, opacity: 0.22 },
    embers: ["#FFD84D", "#FFF3B0", "#FFB23F"],
    sparkle: true,
    blackout: true,
  },
};
export const SPLASH_MS = 2800;

export type CardFinish = {
  frame: string;
  edge: string[];
  holo: number;
  glow: boolean;
  saturation: number;
  rays: boolean;
  sparkle: boolean;
};

const finish = (
  frame: string,
  edge: string[],
  holo: number,
  o: Partial<CardFinish> = {},
): CardFinish => ({
  frame,
  edge,
  holo,
  glow: holo > 0,
  saturation: 1,
  rays: false,
  sparkle: false,
  ...o,
});

export const FINISH: Record<TierKey, CardFinish> = {
  dust: finish("#24202F", ["#24202F", "#24202F"], 0, { saturation: 0 }),
  common: finish("#3A3550", ["#6B6486", "#3A3550", "#5A5475"], 0, {
    saturation: 0.78,
  }),
  uncommon: finish("#3E8F55", ["#BDF5C8", "#7BD88F", "#3E8F55", "#9BE8AC"], 0.35),
  rare: finish("#4FC3F7", ["#BDEBFF", "#4FC3F7", "#1A6F9C", "#8FDBFF"], 0.5),
  epic: finish("#7B4DFF", ["#DCCBFF", "#B18CFF", "#5A2FD6", "#C4A6FF"], 0.62),
  mythic: finish(
    "#FF6EC7",
    ["#FF6EC7", "#FFB86B", "#FEFF9C", "#7AFCFF", "#B28DFF", "#FF6EC7"],
    0.82,
  ),
  grail: finish(
    "#FFD84D",
    ["#FFF3B0", "#FFD84D", "#B8860B", "#FFE98A", "#C99A1A"],
    0.88,
    { rays: true, sparkle: true },
  ),
};

export const CARD_ART = {
  w: 286,
  h: 408,
  inset: 8,
  cx: 135,
  cy: 165,
  panelY: 280,
  mark: { x: -46, size: 360 },
  streaks: [
    [0.08, "brand", "00"],
    [0.17, "brand", "55"],
    [0.23, "brand", "00"],
    [0.38, "brand", "00"],
    [0.44, "brand", "33"],
    [0.45, "white", "22"],
    [0.52, "brand", "00"],
    [0.7, "brand", "00"],
    [0.82, "brand", "44"],
    [0.9, "brand", "00"],
  ] as [number, "brand" | "white", string][],
  holo: [
    [0.05, "#7AFCFF00"],
    [0.28, "#B28DFF"],
    [0.46, "#FF6EC700"],
    [0.62, "#FEFF9C00"],
    [0.8, "#7AFCFF"],
    [0.95, "#FF6EC700"],
  ] as [number, string][],
} as const;

export const CARD_BACK = {
  cy: 170,
  medallion: 79,
  rings: [104, 130, 158],
  bg: ["#3A2A72", "#1F1745", "#100C26", "#090714"],
  edge: ["#7C739C", "#2E2845", "#5B8C99", "#2E2845", "#8A5F86"],
  ring: ["#9DF3FF", "#B18CFF", "#FF6EC7", "#FEFF9C", "#9DF3FF"],
  light: "#9DF3FF",
  foot: "Sealed by MagicBlock VRF",
};

export const SPARKLES = Array.from({ length: 9 }, (_, i) => ({
  x: ((i * 71 + 19) % 244) + 14,
  y: 70 + ((i * 113 + 44) % 205),
  r: 3.5 + (i % 3) * 2.5,
  color: ["#FFFFFF", "#FFE98A", "#FFD84D"][i % 3],
}));

export const CLUTCH_LOGO = {
  viewBox: "10 0 44 60",
  ratio: 44 / 60,
  top: "M12 11A9 9 0 0 1 21 2H43A9 9 0 0 1 52 11V13L44 21L38 17L28 29L21 25L12 34Z",
  bottom:
    "M12 42L21 33L28 37L38 25L44 29L52 21V49A9 9 0 0 1 43 58H21A9 9 0 0 1 12 49Z",
  holo: ["#FF6EC7", "#B18CFF", "#9DF3FF"],
} as const;

export type CardTheme = {
  logo: string;
  size: number;
  mark: { y: number; alpha: number };
  face: [string, string, string, string];
  line: [number, number, number, number];
  extrude: [string, string];
  rim: string;
  bg: [string, string, string, string];
  soft: string;
  caption: string;
  panel: string;
};

export type StockSymbol = "AAPLx" | "TSLAx" | "NVDAx" | "COINx" | "PLTRx";

export type StockLook = {
  symbol: StockSymbol;
  ticker: string;
  company: string;
  foilInk: string;
  glow: string;
  card: CardTheme;
};

export const STOCK_LOOK: Record<StockSymbol, StockLook> = {
  AAPLx: {
    symbol: "AAPLx",
    ticker: "AAPL",
    company: "Apple",
    foilInk: "#E8FBFF",
    glow: "#9DF3FF",
    card: {
      logo: "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701",
      size: 124,
      mark: { y: -26, alpha: 0.08 },
      face: ["#FFFFFF", "#CCF8FF", "#76B9C9", "#305868"],
      line: [0, 0, 0.35, 1],
      extrude: ["#0A1C24", "#183B48"],
      rim: "#FFFFFF",
      bg: ["#236073", "#113342", "#091A26", "#050A12"],
      soft: "#9DF3FF",
      caption: "#CBF7FF",
      panel: "#060B12",
    },
  },
  TSLAx: {
    symbol: "TSLAx",
    ticker: "TSLA",
    company: "Tesla",
    foilInk: "#170507",
    glow: "#FF2D3A",
    card: {
      logo: "M12 5.362l2.475-3.026s4.245.09 8.471 2.054c-1.082 1.636-3.231 2.438-3.231 2.438-.146-1.439-1.154-1.79-4.354-1.79L12 24 8.619 5.034c-3.18 0-4.188.354-4.335 1.792 0 0-2.146-.795-3.229-2.43C5.28 2.431 9.525 2.34 9.525 2.34L12 5.362l-.004.002H12v-.002zm0-3.899c3.415-.03 7.326.528 11.328 2.28.535-.968.672-1.395.672-1.395C19.625.612 15.528.015 12 0 8.472.015 4.375.61 0 2.349c0 0 .195.525.672 1.396C4.674 1.989 8.585 1.435 12 1.46v.003z",
      size: 128,
      mark: { y: 20, alpha: 0.11 },
      face: ["#FF8A8F", "#FF2D3A", "#C50F1C", "#6E040C"],
      line: [0, 0, 0.35, 1],
      extrude: ["#2A0105", "#5A030A"],
      rim: "#FFD0D3",
      bg: ["#A3111C", "#590811", "#1C0410", "#0B0209"],
      soft: "#FF8A8F",
      caption: "#FFC3C7",
      panel: "#0C0610",
    },
  },
  NVDAx: {
    symbol: "NVDAx",
    ticker: "NVDA",
    company: "Nvidia",
    foilInk: "#DCFF8F",
    glow: "#86E81C",
    card: {
      logo: "M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.398 0-.787-.062-1.158-.185v-4.346c1.528.185 1.837.857 2.747 2.385l2.04-1.714s-1.492-1.952-4-1.952a6.016 6.016 0 0 0-.796.035m0-4.735v2.138l.424-.027c5.45-.185 9.01 4.47 9.01 4.47s-4.08 4.964-8.33 4.964c-.37 0-.733-.035-1.095-.097v1.325c.3.035.61.062.91.062 3.957 0 6.82-2.023 9.593-4.408.459.371 2.34 1.263 2.73 1.652-2.633 2.208-8.772 3.984-12.253 3.984-.335 0-.653-.018-.971-.053v1.864H24V4.063zm0 10.326v1.131c-3.657-.654-4.673-4.46-4.673-4.46s1.758-1.944 4.673-2.262v1.237H8.94c-1.528-.186-2.73 1.245-2.73 1.245s.68 2.412 2.739 3.11M2.456 10.9s2.164-3.197 6.5-3.533V6.201C4.153 6.59 0 10.653 0 10.653s2.35 6.802 8.948 7.42v-1.237c-4.84-.6-6.492-5.936-6.492-5.936z",
      size: 148,
      mark: { y: -62, alpha: 0.07 },
      face: ["#E6FF9E", "#A8EC2A", "#5FA000", "#274A00"],
      line: [0, 0, 0.35, 1],
      extrude: ["#0B1A00", "#1F3B00"],
      rim: "#F1FFD0",
      bg: ["#3A7A14", "#17400A", "#081A07", "#030B04"],
      soft: "#C6FF73",
      caption: "#D8FFA8",
      panel: "#050C06",
    },
  },
  COINx: {
    symbol: "COINx",
    ticker: "COIN",
    company: "Coinbase",
    foilInk: "#CFE2FF",
    glow: "#3B82F6",
    card: {
      logo: "M12 2a10 10 0 1 0 9.48 13.15h-4.27a6 6 0 1 1 0-6.3h4.27A10 10 0 0 0 12 2z",
      size: 128,
      mark: { y: -42, alpha: 0.09 },
      face: ["#BFE0FF", "#4F94FF", "#1652F0", "#0A2B99"],
      line: [0, 0, 0.35, 1],
      extrude: ["#05144D", "#0E2D8C"],
      rim: "#DCEEFF",
      bg: ["#1652F0", "#0B2980", "#061442", "#03081C"],
      soft: "#7FB6FF",
      caption: "#BFD9FF",
      panel: "#050918",
    },
  },
  PLTRx: {
    symbol: "PLTRx",
    ticker: "PLTR",
    company: "Palantir",
    foilInk: "#ECE4FF",
    glow: "#B18CFF",
    card: {
      logo: "M12 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 18.2 12 22l7.5-3.8-1.4-2.7L12 18.6l-6.1-3.1-1.4 2.7z",
      size: 126,
      mark: { y: -42, alpha: 0.09 },
      face: ["#F1E9FF", "#C3A4FF", "#7B4DFF", "#3C1A9E"],
      line: [0, 0, 0.35, 1],
      extrude: ["#170742", "#31127D"],
      rim: "#F5EEFF",
      bg: ["#562BB8", "#2B1463", "#12092E", "#070414"],
      soft: "#C9B0FF",
      caption: "#E2D4FF",
      panel: "#0A0618",
    },
  },
};

export const getStockLook = (symbol?: string): StockLook => {
  if (symbol && symbol in STOCK_LOOK) {
    return STOCK_LOOK[symbol as StockSymbol];
  }
  return STOCK_LOOK.NVDAx;
};
