import type { CSSProperties } from "react";

const ITEM_TINT_COLORS = [
  "#e07a5f",
  "#3d405b",
  "#81b29a",
  "#f2cc8f",
] as const;

type ItemTintColor = (typeof ITEM_TINT_COLORS)[number];

type ItemTintThemeConfig = {
  accent: string;
  border: string;
  face: string;
  wash: string;
  buttonBase: string;
  buttonFace: string;
  buttonHighlight: string;
  buttonShadow: string;
  buttonSpinnerTrack: string;
  buttonText: string;
};

type ItemCardStyle = CSSProperties & {
  "--item-card-border": string;
  "--item-card-face": string;
  "--item-card-wash": string;
};

type ItemButtonStyle = CSSProperties & {
  "--button-base": string;
  "--button-border": string;
  "--button-face": string;
  "--button-highlight": string;
  "--button-shadow-ambient": string;
  "--button-spinner-track": string;
  "--button-text": string;
};

export type ItemTintTheme = {
  accent: string;
  buttonStyle: ItemButtonStyle;
  cardStyle: ItemCardStyle;
  tintColor: ItemTintColor;
};

export type HistoryEventTheme = {
  accent: string;
  cardStyle: ItemCardStyle;
};

const ITEM_TINT_THEME_CONFIG: Record<ItemTintColor, ItemTintThemeConfig> = {
  "#e07a5f": {
    accent: "#c96448",
    border: "rgba(224, 122, 95, 0.28)",
    face: "#f4ddd6",
    wash: "rgba(255, 255, 255, 0.18)",
    buttonBase: "#934b3a",
    buttonFace: "#b75f49",
    buttonHighlight: "rgba(255, 255, 255, 0.2)",
    buttonShadow: "rgba(224, 122, 95, 0.18)",
    buttonSpinnerTrack: "rgba(255, 247, 242, 0.26)",
    buttonText: "#fff7f2",
  },
  "#3d405b": {
    accent: "#3d405b",
    border: "rgba(61, 64, 91, 0.24)",
    face: "#dee1eb",
    wash: "rgba(255, 255, 255, 0.16)",
    buttonBase: "#2c2f44",
    buttonFace: "#4a4e6d",
    buttonHighlight: "rgba(255, 255, 255, 0.16)",
    buttonShadow: "rgba(61, 64, 91, 0.16)",
    buttonSpinnerTrack: "rgba(249, 248, 255, 0.24)",
    buttonText: "#f9f8ff",
  },
  "#81b29a": {
    accent: "#5f8d76",
    border: "rgba(129, 178, 154, 0.28)",
    face: "#dbe9e1",
    wash: "rgba(255, 255, 255, 0.18)",
    buttonBase: "#496956",
    buttonFace: "#628a75",
    buttonHighlight: "rgba(255, 255, 255, 0.18)",
    buttonShadow: "rgba(129, 178, 154, 0.18)",
    buttonSpinnerTrack: "rgba(247, 255, 249, 0.24)",
    buttonText: "#f7fff9",
  },
  "#f2cc8f": {
    accent: "#ad8343",
    border: "rgba(242, 204, 143, 0.32)",
    face: "#f5e7cc",
    wash: "rgba(255, 255, 255, 0.2)",
    buttonBase: "#966b31",
    buttonFace: "#bb8b47",
    buttonHighlight: "rgba(255, 255, 255, 0.2)",
    buttonShadow: "rgba(173, 131, 67, 0.16)",
    buttonSpinnerTrack: "rgba(255, 248, 239, 0.24)",
    buttonText: "#fff8ef",
  },
};

const HISTORY_EVENT_THEME_CONFIG = {
  earn: {
    accent: "#5f8d76",
    border: "rgba(129, 178, 154, 0.3)",
    face: "#dbe9e1",
    wash: "rgba(255, 255, 255, 0.18)",
  },
  use: {
    accent: "#c96448",
    border: "rgba(224, 122, 95, 0.3)",
    face: "#f4ddd6",
    wash: "rgba(255, 255, 255, 0.18)",
  },
} as const;

export function getItemTintTheme(
  tintColor: string | null | undefined,
  fallbackSeed: string,
): ItemTintTheme {
  const resolvedTintColor = isItemTintColor(tintColor)
    ? tintColor
    : ITEM_TINT_COLORS[stablePaletteOffset(fallbackSeed) % ITEM_TINT_COLORS.length];
  const config = ITEM_TINT_THEME_CONFIG[resolvedTintColor];

  return {
    accent: config.accent,
    buttonStyle: {
      "--button-base": config.buttonBase,
      "--button-border": config.border,
      "--button-face": config.buttonFace,
      "--button-highlight": config.buttonHighlight,
      "--button-shadow-ambient": config.buttonShadow,
      "--button-spinner-track": config.buttonSpinnerTrack,
      "--button-text": config.buttonText,
    },
    cardStyle: {
      "--item-card-border": config.border,
      "--item-card-face": config.face,
      "--item-card-wash": config.wash,
    },
    tintColor: resolvedTintColor,
  };
}

export function getHistoryEventTheme(deltaPoints: number): HistoryEventTheme {
  const config = deltaPoints >= 0
    ? HISTORY_EVENT_THEME_CONFIG.earn
    : HISTORY_EVENT_THEME_CONFIG.use;

  return {
    accent: config.accent,
    cardStyle: {
      "--item-card-border": config.border,
      "--item-card-face": config.face,
      "--item-card-wash": config.wash,
    },
  };
}

function isItemTintColor(value: string | null | undefined): value is ItemTintColor {
  return value !== undefined && value !== null && ITEM_TINT_COLORS.includes(value as ItemTintColor);
}

function stablePaletteOffset(seed: string) {
  let hash = 0;

  for (const char of seed) {
    hash = (hash * 31 + char.charCodeAt(0)) % 2147483647;
  }

  return Math.abs(hash);
}
