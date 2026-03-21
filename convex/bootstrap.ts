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
  { seedKey: "brush-teeth", name: "Brush teeth", pointSlug: "screen", rewardPoints: 5, sortOrder: 50 },
  { seedKey: "read-a-book", name: "Read a book", pointSlug: "screen", rewardPoints: 5, sortOrder: 60 },
  { seedKey: "help-cook", name: "Help cook", pointSlug: "screen", rewardPoints: 5, sortOrder: 70 },
  {
    seedKey: "good-youtube",
    name: "좋은 유튜브 보기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 80,
  },
  { seedKey: "brush-teeth-alone", name: "혼자 양치", pointSlug: "screen", rewardPoints: 5, sortOrder: 90 },
  {
    seedKey: "todays-homework",
    name: "그날 숙제 하기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 100,
  },
  {
    seedKey: "drink-water-alone-all-day",
    name: "하루 동안 물 혼자 마시기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 110,
  },
  { seedKey: "trampoline", name: "트램폴린", pointSlug: "screen", rewardPoints: 5, sortOrder: 120 },
  {
    seedKey: "board-game-domino-lego",
    name: "보드게임/도미노/레고 하기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 130,
  },
  { seedKey: "weekend-outing", name: "주말 외출", pointSlug: "screen", rewardPoints: 5, sortOrder: 140 },
  {
    seedKey: "talk-about-school",
    name: "학교 있었던 이야기 해주기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 150,
  },
  { seedKey: "hallway-running", name: "복도 뛰기", pointSlug: "screen", rewardPoints: 5, sortOrder: 160 },
  {
    seedKey: "explain-kangaroo-for-real",
    name: "캥거루라고 한거 진짜 설명 해주기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 170,
  },
  {
    seedKey: "hug-and-kiss",
    name: "허그 + 뽀뽀 해주기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 180,
  },
  {
    seedKey: "put-away-clothes",
    name: "옷 벗고 빨래통이나 옷장에 넣기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 190,
  },
  { seedKey: "dress-alone", name: "옷 혼자 입기", pointSlug: "screen", rewardPoints: 5, sortOrder: 200 },
  { seedKey: "watch-movie", name: "영화 보기", pointSlug: "screen", rewardPoints: 5, sortOrder: 210 },
  { seedKey: "neighborhood-walk", name: "동네 산책", pointSlug: "screen", rewardPoints: 5, sortOrder: 220 },
  {
    seedKey: "no-computer-first-hour",
    name: "일어 나서 1시간 동안 컴퓨터 말고 딴거 하기",
    pointSlug: "screen",
    rewardPoints: 5,
    sortOrder: 230,
  },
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
