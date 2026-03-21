import { mutation } from "./_generated/server";
import { DEFAULT_TIMEZONE } from "./constants";
import { slugify } from "./lib/format";
import { pickRandomTintColor } from "./lib/tintColors";

const pointTypeSeeds = [
  { name: "Food", slug: "food", themeKey: "amber", sortOrder: 10 },
  { name: "Screen", slug: "screen", themeKey: "periwinkle", sortOrder: 20 },
] as const;

const questSeeds = [
  { seedKey: "eat-avocado", name: "Eat Avocado", pointSlug: "food", rewardPoints: 3, sortOrder: 10 },
  { seedKey: "help-dishes", name: "Help With Dishes", pointSlug: "food", rewardPoints: 4, sortOrder: 20 },
  { seedKey: "read-book", name: "Read 20 Minutes", pointSlug: "screen", rewardPoints: 5, sortOrder: 30 },
  { seedKey: "practice-piano", name: "Practice Piano", pointSlug: "screen", rewardPoints: 4, sortOrder: 40 },
] as const;

const ticketSeeds: Array<{
  seedKey: string;
  name: string;
  pointSlug: string;
  costPoints: number;
  ticketKind: "generic" | "screen_time_extension";
  screenTarget?: "youtube" | "geometry_dash";
  grantedMinutes?: number;
  sortOrder: number;
}> = [
  {
    seedKey: "dessert-pick",
    name: "Pick Dessert",
    pointSlug: "food",
    costPoints: 8,
    ticketKind: "generic",
    sortOrder: 10,
  },
  {
    seedKey: "youtube-extension",
    name: "More YouTube Time",
    pointSlug: "screen",
    costPoints: 5,
    ticketKind: "screen_time_extension",
    screenTarget: "youtube",
    grantedMinutes: 15,
    sortOrder: 20,
  },
  {
    seedKey: "geometry-dash-extension",
    name: "More Geometry Dash Time",
    pointSlug: "screen",
    costPoints: 5,
    ticketKind: "screen_time_extension",
    screenTarget: "geometry_dash",
    grantedMinutes: 15,
    sortOrder: 30,
  },
];

const policySeeds = [
  {
    target: "youtube",
    displayName: "YouTube",
    baseDailyMinutes: 60,
  },
  {
    target: "geometry_dash",
    displayName: "Geometry Dash",
    baseDailyMinutes: 60,
  },
] as const;

export const ensureSeedData = mutation({
  args: {},
  handler: async (ctx) => {
    const pointTypeIds = new Map<string, any>();

    for (const seed of pointTypeSeeds) {
      const existing = await ctx.db
        .query("pointTypes")
        .withIndex("by_slug", (q) => q.eq("slug", seed.slug))
        .first();

      if (existing) {
        pointTypeIds.set(seed.slug, existing._id);
        await ctx.db.patch(existing._id, {
          name: seed.name,
          themeKey: seed.themeKey,
          sortOrder: seed.sortOrder,
          isActive: true,
        });
        continue;
      }

      const insertedId = await ctx.db.insert("pointTypes", {
        ...seed,
        isActive: true,
      });
      pointTypeIds.set(seed.slug, insertedId);
    }

    for (const seed of questSeeds) {
      const pointTypeId = pointTypeIds.get(seed.pointSlug);
      if (!pointTypeId) {
        continue;
      }

      const existing = await ctx.db
        .query("quests")
        .withIndex("by_seedKey", (q) => q.eq("seedKey", seed.seedKey))
        .first();

      if (existing) {
        await ctx.db.patch(existing._id, {
          name: seed.name,
          tintColor: existing.tintColor ?? pickRandomTintColor(),
          pointTypeId,
          rewardPoints: seed.rewardPoints,
          sortOrder: seed.sortOrder,
          isActive: true,
        });
        continue;
      }

      await ctx.db.insert("quests", {
        seedKey: seed.seedKey,
        name: seed.name,
        tintColor: pickRandomTintColor(),
        pointTypeId,
        rewardPoints: seed.rewardPoints,
        sortOrder: seed.sortOrder,
        isActive: true,
      });
    }

    for (const seed of ticketSeeds) {
      const pointTypeId = pointTypeIds.get(seed.pointSlug);
      if (!pointTypeId) {
        continue;
      }

      const existing = await ctx.db
        .query("tickets")
        .withIndex("by_seedKey", (q) => q.eq("seedKey", seed.seedKey))
        .first();

      if (existing) {
        await ctx.db.patch(existing._id, {
          name: seed.name,
          tintColor: existing.tintColor ?? pickRandomTintColor(),
          pointTypeId,
          costPoints: seed.costPoints,
          ticketKind: seed.ticketKind,
          screenTarget: seed.screenTarget,
          grantedMinutes: seed.grantedMinutes,
          sortOrder: seed.sortOrder,
          isActive: true,
        });
        continue;
      }

      await ctx.db.insert("tickets", {
        seedKey: seed.seedKey,
        name: seed.name,
        tintColor: pickRandomTintColor(),
        pointTypeId,
        costPoints: seed.costPoints,
        ticketKind: seed.ticketKind,
        screenTarget: seed.screenTarget,
        grantedMinutes: seed.grantedMinutes,
        sortOrder: seed.sortOrder,
        isActive: true,
      });
    }

    for (const seed of policySeeds) {
      const existing = await ctx.db
        .query("screenTimePolicies")
        .withIndex("by_target", (q) => q.eq("target", seed.target))
        .first();

      if (existing) {
        await ctx.db.patch(existing._id, {
          displayName: seed.displayName,
          baseDailyMinutes: seed.baseDailyMinutes,
          breakIntervalMinutes: 18,
          breakDurationMinutes: 2,
          timezone: DEFAULT_TIMEZONE,
          isActive: true,
        });
        continue;
      }

      await ctx.db.insert("screenTimePolicies", {
        target: seed.target,
        displayName: seed.displayName,
        baseDailyMinutes: seed.baseDailyMinutes,
        breakIntervalMinutes: 18,
        breakDurationMinutes: 2,
        timezone: DEFAULT_TIMEZONE,
        isActive: true,
      });
    }

    return {
      ok: true,
      seededAt: Date.now(),
      slugPreview: slugify("TuJo Point"),
    };
  },
});
