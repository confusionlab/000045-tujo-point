import type { CSSProperties } from "react";

export type ButtonThemeStyle = CSSProperties & {
  "--button-base": string;
  "--button-border": string;
  "--button-face": string;
  "--button-highlight": string;
  "--button-shadow-ambient": string;
  "--button-spinner-track": string;
  "--button-text": string;
};

export function createButtonThemeStyle({
  border,
  buttonText,
  face,
  highlight,
  spinnerTrack,
}: {
  border?: string;
  buttonText: string;
  face: string;
  highlight: string;
  spinnerTrack: string;
}): ButtonThemeStyle {
  const base = darkenHex(face, 0.26);
  const borderRgb = hexToRgb(darkenHex(face, 0.38));

  return {
    "--button-base": base,
    "--button-border": border ?? `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, 0.24)`,
    "--button-face": face,
    "--button-highlight": highlight,
    "--button-shadow-ambient": `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, 0.18)`,
    "--button-spinner-track": spinnerTrack,
    "--button-text": buttonText,
  };
}

function darkenHex(hex: string, amount: number) {
  const { r, g, b } = hexToRgb(hex);

  return rgbToHex({
    r: Math.round(r * (1 - amount)),
    g: Math.round(g * (1 - amount)),
    b: Math.round(b * (1 - amount)),
  });
}

function hexToRgb(hex: string) {
  const normalized = hex.replace("#", "");
  const expanded =
    normalized.length === 3
      ? normalized
          .split("")
          .map((part) => part + part)
          .join("")
      : normalized;

  return {
    r: Number.parseInt(expanded.slice(0, 2), 16),
    g: Number.parseInt(expanded.slice(2, 4), 16),
    b: Number.parseInt(expanded.slice(4, 6), 16),
  };
}

function rgbToHex({
  r,
  g,
  b,
}: {
  r: number;
  g: number;
  b: number;
}) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}
