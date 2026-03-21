import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { pickRandomTintColor } from "./lib/tintColors";

export const upsert = mutation({
  args: {
    id: v.optional(v.id("quests")),
    name: v.string(),
    pointTypeId: v.id("pointTypes"),
    rewardPoints: v.number(),
    sortOrder: v.number(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    if (args.id) {
      const existing = await ctx.db.get(args.id);
      if (!existing) {
        throw new Error("quest_not_found");
      }

      await ctx.db.patch(args.id, {
        name: args.name,
        tintColor: existing.tintColor ?? pickRandomTintColor(),
        pointTypeId: args.pointTypeId,
        rewardPoints: args.rewardPoints,
        sortOrder: args.sortOrder,
        isActive: args.isActive,
      });
      return args.id;
    }

    return await ctx.db.insert("quests", {
      name: args.name,
      tintColor: pickRandomTintColor(),
      pointTypeId: args.pointTypeId,
      rewardPoints: args.rewardPoints,
      sortOrder: args.sortOrder,
      isActive: args.isActive,
    });
  },
});

export const archive = mutation({
  args: {
    id: v.id("quests"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { isActive: false });
    return { ok: true };
  },
});
