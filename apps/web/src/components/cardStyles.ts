function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export type CardTone = "panel" | "paper" | "sandDark" | "cream" | "soft";
export type CardPadding = "none" | "sm" | "md" | "lg";
export type CardShadow = "default" | "soft" | "none";

function getCardToneClass(tone: CardTone) {
  return tone === "panel"
    ? "ui-card--panel"
    : tone === "paper"
      ? "ui-card--paper"
      : tone === "sandDark"
        ? "ui-card--sand-dark"
        : tone === "cream"
          ? "ui-card--cream"
          : "ui-card--soft";
}

export function getCardClassName({
  className,
  padding = "none",
  shadow = "default",
  tone = "paper",
}: {
  className?: string;
  padding?: CardPadding;
  shadow?: CardShadow;
  tone?: CardTone;
} = {}) {
  return cn(
    "ui-card",
    getCardToneClass(tone),
    shadow === "soft" && "ui-card--soft-shadow",
    shadow === "none" && "ui-card--flat",
    padding === "sm" && "p-4",
    padding === "md" && "p-5",
    padding === "lg" && "p-8",
    className,
  );
}
