import { tintColors, type TintColor } from "../constants";

export function pickRandomTintColor(): TintColor {
  return tintColors[Math.floor(Math.random() * tintColors.length)] ?? tintColors[0];
}
