import { v } from "convex/values";

export const screenTargets = ["youtube", "geometry_dash"] as const;
export type ScreenTarget = (typeof screenTargets)[number];

export const themeKeys = [
  "amber",
  "olive",
  "periwinkle",
  "rose",
  "mocha",
] as const;
export type ThemeKey = (typeof themeKeys)[number];

export const screenTargetValidator = v.union(
  v.literal("youtube"),
  v.literal("geometry_dash"),
);

export const themeKeyValidator = v.union(
  v.literal("amber"),
  v.literal("olive"),
  v.literal("periwinkle"),
  v.literal("rose"),
  v.literal("mocha"),
);

export const ticketKindValidator = v.union(
  v.literal("generic"),
  v.literal("screen_time_extension"),
);

export const requestStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
);

export const pointEventKindValidator = v.union(
  v.literal("questApproved"),
  v.literal("ticketUsed"),
);

export const sourceTypeValidator = v.union(
  v.literal("quest"),
  v.literal("ticket"),
);

export const DEFAULT_TIMEZONE = "Asia/Seoul";

export function isScreenTarget(value: string | null): value is ScreenTarget {
  return value === "youtube" || value === "geometry_dash";
}
