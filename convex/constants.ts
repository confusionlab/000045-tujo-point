import { v } from "convex/values";

export const screenTargets = ["youtube", "geometry_dash"] as const;
export type ScreenTarget = (typeof screenTargets)[number];

export const weekdayKeys = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
export type WeekdayKey = (typeof weekdayKeys)[number];

export const tintColors = [
  "#e07a5f",
  "#3d405b",
  "#81b29a",
  "#f2cc8f",
] as const;
export type TintColor = (typeof tintColors)[number];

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

export const dailyMinutesByWeekdayValidator = v.object({
  monday: v.number(),
  tuesday: v.number(),
  wednesday: v.number(),
  thursday: v.number(),
  friday: v.number(),
  saturday: v.number(),
  sunday: v.number(),
});

export const themeKeyValidator = v.union(
  v.literal("amber"),
  v.literal("olive"),
  v.literal("periwinkle"),
  v.literal("rose"),
  v.literal("mocha"),
);

export const tintColorValidator = v.union(
  v.literal("#e07a5f"),
  v.literal("#3d405b"),
  v.literal("#81b29a"),
  v.literal("#f2cc8f"),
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
