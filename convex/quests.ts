import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { pickRandomTintColor } from "./lib/tintColors";

const SORT_ORDER_STEP = 10;

export const upsert = mutation({
  args: {
    id: v.optional(v.id("quests")),
    name: v.string(),
    pointTypeId: v.id("pointTypes"),
    rewardPoints: v.number(),
    sortOrder: v.optional(v.number()),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const existingItems = await ctx.db.query("quests").collect();

    if (args.id) {
      const existing = existingItems.find((item) => item._id === args.id);
      if (!existing) {
        throw new Error("quest_not_found");
      }

      await ctx.db.patch(args.id, {
        name: args.name,
        tintColor: existing.tintColor ?? pickRandomTintColor(),
        pointTypeId: args.pointTypeId,
        rewardPoints: args.rewardPoints,
        sortOrder: args.sortOrder ?? existing.sortOrder,
        isActive: args.isActive,
      });
      return args.id;
    }

    return await ctx.db.insert("quests", {
      name: args.name,
      tintColor: pickRandomTintColor(),
      pointTypeId: args.pointTypeId,
      rewardPoints: args.rewardPoints,
      sortOrder: args.sortOrder ?? getNextSortOrder(existingItems),
      isActive: args.isActive,
    });
  },
});

export const reorder = mutation({
  args: {
    ids: v.array(v.id("quests")),
  },
  handler: async (ctx, args) => {
    const existingItems = (await ctx.db.query("quests").collect()).filter(
      (item) => item.isActive,
    );
    if (existingItems.length !== args.ids.length) {
      throw new Error("Quest list is out of date. Refresh and try again.");
    }

    const existingIds = new Set(existingItems.map((item) => String(item._id)));
    const proposedIds = new Set(args.ids.map((id) => String(id)));

    if (
      proposedIds.size !== args.ids.length ||
      args.ids.some((id) => !existingIds.has(String(id)))
    ) {
      throw new Error("Quest order is invalid.");
    }

    for (const [index, id] of args.ids.entries()) {
      await ctx.db.patch(id, {
        sortOrder: (index + 1) * SORT_ORDER_STEP,
      });
    }

    return { ok: true };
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

function getNextSortOrder(items: Array<{ sortOrder: number }>) {
  const maxSortOrder = items.reduce(
    (currentMax, item) => Math.max(currentMax, item.sortOrder),
    0,
  );

  return maxSortOrder + SORT_ORDER_STEP;
}
