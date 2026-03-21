import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createButtonThemeStyle } from "@/lib/buttonTheme";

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
  buttonFace: string;
  buttonHighlight: string;
  buttonSpinnerTrack: string;
  buttonText: string;
};

type ItemCardStyle = CSSProperties & {
  "--item-card-border": string;
  "--item-card-face": string;
  "--item-card-texture-image"?: string;
  "--item-card-texture-mode"?: string;
  "--item-card-texture-opacity"?: string;
  "--item-card-wash": string;
};

type ItemButtonStyle = CSSProperties & {
  "--button-base": string;
  "--button-base-texture-image"?: string;
  "--button-base-texture-mode"?: string;
  "--button-border": string;
  "--button-face": string;
  "--button-face-texture-image"?: string;
  "--button-face-texture-mode"?: string;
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
    buttonFace: "#b75f49",
    buttonHighlight: "rgba(255, 255, 255, 0.2)",
    buttonSpinnerTrack: "rgba(255, 247, 242, 0.26)",
    buttonText: "#fff7f2",
  },
  "#3d405b": {
    accent: "#3d405b",
    border: "rgba(61, 64, 91, 0.24)",
    face: "#dee1eb",
    wash: "rgba(255, 255, 255, 0.16)",
    buttonFace: "#4a4e6d",
    buttonHighlight: "rgba(255, 255, 255, 0.16)",
    buttonSpinnerTrack: "rgba(249, 248, 255, 0.24)",
    buttonText: "#f9f8ff",
  },
  "#81b29a": {
    accent: "#5f8d76",
    border: "rgba(129, 178, 154, 0.28)",
    face: "#dbe9e1",
    wash: "rgba(255, 255, 255, 0.18)",
    buttonFace: "#628a75",
    buttonHighlight: "rgba(255, 255, 255, 0.18)",
    buttonSpinnerTrack: "rgba(247, 255, 249, 0.24)",
    buttonText: "#f7fff9",
  },
  "#f2cc8f": {
    accent: "#ad8343",
    border: "rgba(242, 204, 143, 0.32)",
    face: "#f5e7cc",
    wash: "rgba(255, 255, 255, 0.2)",
    buttonFace: "#bb8b47",
    buttonHighlight: "rgba(255, 255, 255, 0.2)",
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
    buttonStyle: createButtonThemeStyle({
      border: config.border,
      buttonText: config.buttonText,
      face: config.buttonFace,
      highlight: config.buttonHighlight,
      spinnerTrack: config.buttonSpinnerTrack,
    }) as ItemButtonStyle,
    cardStyle: {
      "--item-card-border": config.border,
      "--item-card-face": config.face,
      "--item-card-wash": config.wash,
    },
    tintColor: resolvedTintColor,
  };
}

export function useItemTintTheme(
  tintColor: string | null | undefined,
  fallbackSeed: string,
): ItemTintTheme {
  const theme = useMemo(() => getItemTintTheme(tintColor, fallbackSeed), [tintColor, fallbackSeed]);
  const cardTexture = useResolvedPaperTexture(theme.cardStyle["--item-card-face"]);
  const buttonBaseTexture = useResolvedPaperTexture(theme.buttonStyle["--button-base"]);
  const buttonFaceTexture = useResolvedPaperTexture(theme.buttonStyle["--button-face"]);

  return useMemo(
    () => ({
      ...theme,
      buttonStyle: {
        ...theme.buttonStyle,
        ...(buttonBaseTexture
          ? {
              "--button-base-texture-image": buttonBaseTexture,
              "--button-base-texture-mode": "normal",
            }
          : null),
        ...(buttonFaceTexture
          ? {
              "--button-face-texture-image": buttonFaceTexture,
              "--button-face-texture-mode": "normal",
            }
          : null),
      },
      cardStyle: applyDynamicTextureToCardStyle(theme.cardStyle, cardTexture),
    }),
    [buttonBaseTexture, buttonFaceTexture, cardTexture, theme],
  );
}

export function useHistoryEventTheme(deltaPoints: number): HistoryEventTheme {
  const theme = useMemo(() => getHistoryEventTheme(deltaPoints), [deltaPoints]);
  const cardTexture = useResolvedPaperTexture(theme.cardStyle["--item-card-face"]);

  return useMemo(
    () => ({
      ...theme,
      cardStyle: applyDynamicTextureToCardStyle(theme.cardStyle, cardTexture),
    }),
    [cardTexture, theme],
  );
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

const tintedPaperTextureCache = new Map<string, string>();
let basePaperTexturePromise: Promise<ImageData> | null = null;

function useResolvedPaperTexture(color: string | undefined) {
  const [textureImage, setTextureImage] = useState<string>();

  useEffect(() => {
    if (!color || !shouldUseDynamicPaperTextures()) {
      setTextureImage(undefined);
      return;
    }

    let cancelled = false;

    resolveTintedPaperTextureCssValue(color)
      .then((resolvedTexture) => {
        if (!cancelled) {
          setTextureImage(resolvedTexture);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTextureImage(undefined);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [color]);

  return textureImage;
}

function applyDynamicTextureToCardStyle(
  cardStyle: ItemCardStyle,
  textureImage: string | undefined,
): ItemCardStyle {
  if (!textureImage) {
    return cardStyle;
  }

  return {
    ...cardStyle,
    backgroundColor: cardStyle["--item-card-face"],
    backgroundImage:
      `linear-gradient(${cardStyle["--item-card-wash"]}, ${cardStyle["--item-card-wash"]}), ${textureImage}`,
    backgroundRepeat: "repeat, repeat",
    backgroundSize: "auto, 220px 220px",
    backgroundBlendMode: "normal",
    "--item-card-texture-opacity": "0",
  };
}

function shouldUseDynamicPaperTextures() {
  if (typeof document === "undefined") {
    return false;
  }

  const root = document.documentElement;

  return root.dataset.platform === "ios" && root.dataset.displayMode === "standalone";
}

async function resolveTintedPaperTextureCssValue(color: string) {
  const normalizedColor = color.trim().toLowerCase();
  const cachedTexture = tintedPaperTextureCache.get(normalizedColor);

  if (cachedTexture) {
    return cachedTexture;
  }

  const baseTexture = await loadBasePaperTexture();
  const tint = hexToRgb(normalizedColor);
  const canvas = document.createElement("canvas");

  canvas.width = baseTexture.width;
  canvas.height = baseTexture.height;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas 2D context unavailable");
  }

  const tintedTexture = context.createImageData(baseTexture.width, baseTexture.height);
  const sourcePixels = baseTexture.data;
  const targetPixels = tintedTexture.data;

  for (let index = 0; index < sourcePixels.length; index += 4) {
    const luminance =
      (0.2126 * sourcePixels[index] +
        0.7152 * sourcePixels[index + 1] +
        0.0722 * sourcePixels[index + 2]) /
      255;

    targetPixels[index] = Math.round(tint.r * luminance);
    targetPixels[index + 1] = Math.round(tint.g * luminance);
    targetPixels[index + 2] = Math.round(tint.b * luminance);
    targetPixels[index + 3] = sourcePixels[index + 3];
  }

  context.putImageData(tintedTexture, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", 0.86);
  });
  const cssValue = blob
    ? `url("${URL.createObjectURL(blob)}")`
    : `url("${canvas.toDataURL("image/webp", 0.86)}")`;
  tintedPaperTextureCache.set(normalizedColor, cssValue);

  return cssValue;
}

function loadBasePaperTexture() {
  if (basePaperTexturePromise) {
    return basePaperTexturePromise;
  }

  basePaperTexturePromise = new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("Document unavailable"));
      return;
    }

    const image = new Image();

    image.decoding = "async";
    image.onload = () => {
      const canvas = document.createElement("canvas");

      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;

      const context = canvas.getContext("2d");

      if (!context) {
        reject(new Error("Canvas 2D context unavailable"));
        return;
      }

      context.drawImage(image, 0, 0);
      resolve(context.getImageData(0, 0, canvas.width, canvas.height));
    };
    image.onerror = () => {
      reject(new Error("Failed to load paper texture"));
    };
    image.src = "/paper.webp";
  });

  return basePaperTexturePromise;
}

function hexToRgb(hex: string) {
  const normalized = hex.replace("#", "");

  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}
