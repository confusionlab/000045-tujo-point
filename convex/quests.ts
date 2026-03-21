import { v } from "convex/values";
import { mutation } from "./_generated/server";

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
      await ctx.db.patch(args.id, {
        name: args.name,
        pointTypeId: args.pointTypeId,
        rewardPoints: args.rewardPoints,
        sortOrder: args.sortOrder,
        isActive: args.isActive,
      });
      return args.id;
    }

    return await ctx.db.insert("quests", {
      name: args.name,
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
