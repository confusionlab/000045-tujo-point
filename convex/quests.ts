import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import { rejectPendingQuestRequests } from "./lib/deleteHelpers";
import { sortByOrder } from "./lib/state";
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
    const [existingItems, pointType] = await Promise.all([
      ctx.db.query("quests").collect(),
      ctx.db.get(args.pointTypeId),
    ]);

    if (!pointType) {
      throw new Error("point_type_not_found");
    }

    if (args.id) {
      const existing = existingItems.find((item) => item._id === args.id);
      if (!existing) {
        throw new Error("quest_not_found");
      }

      const movedPointType =
        existing.pointTypeId !== args.pointTypeId ||
        (!existing.isActive && args.isActive);

      await ctx.db.patch(args.id, {
        name: args.name,
        tintColor: existing.tintColor ?? pickRandomTintColor(),
        pointTypeId: args.pointTypeId,
        rewardPoints: args.rewardPoints,
        sortOrder:
          args.sortOrder ??
          (movedPointType
            ? getNextSortOrder(existingItems, args.pointTypeId)
            : existing.sortOrder),
        isActive: args.isActive,
      });
      return args.id;
    }

    return await ctx.db.insert("quests", {
      name: args.name,
      tintColor: pickRandomTintColor(),
      pointTypeId: args.pointTypeId,
      rewardPoints: args.rewardPoints,
      sortOrder: args.sortOrder ?? getNextSortOrder(existingItems, args.pointTypeId),
      isActive: args.isActive,
    });
  },
});

export const reorder = mutation({
  args: {
    pointTypeId: v.id("pointTypes"),
    ids: v.array(v.id("quests")),
  },
  handler: async (ctx, args) => {
    const existingItems = sortByOrder(
      (await ctx.db.query("quests").collect()).filter(
        (item) => item.isActive && item.pointTypeId === args.pointTypeId,
      ),
    );
    const existingItemsById = new Map(
      existingItems.map((item) => [String(item._id), item] as const),
    );
    const submittedIds = new Set<string>();

    for (const id of args.ids) {
      const normalizedId = String(id);
      if (
        submittedIds.has(normalizedId) ||
        !existingItemsById.has(normalizedId)
      ) {
        throw new Error("Quest order is invalid.");
      }

      submittedIds.add(normalizedId);
    }

    const orderedItems = [
      ...args.ids.map((id) => existingItemsById.get(String(id))!),
      ...existingItems.filter((item) => !submittedIds.has(String(item._id))),
    ];

    for (const [index, item] of orderedItems.entries()) {
      await ctx.db.patch(item._id, {
        sortOrder: (index + 1) * SORT_ORDER_STEP,
      });
    }

    return { ok: true };
  },
});

export const remove = mutation({
  args: {
    id: v.id("quests"),
  },
  handler: async (ctx, args) => {
    const quest = await ctx.db.get(args.id);
    if (!quest) {
      return { ok: true };
    }

    await rejectPendingQuestRequests(ctx, quest._id);
    await ctx.db.delete(quest._id);
    return { ok: true };
  },
});

function getNextSortOrder(
  items: Array<{
    isActive: boolean;
    pointTypeId: Id<"pointTypes">;
    sortOrder: number;
  }>,
  pointTypeId: Id<"pointTypes">,
) {
  const relevantItems = items.filter(
    (item) => item.isActive && item.pointTypeId === pointTypeId,
  );
  const maxSortOrder = relevantItems.reduce(
    (currentMax, item) => Math.max(currentMax, item.sortOrder),
    0,
  );

  return maxSortOrder + SORT_ORDER_STEP;
}
