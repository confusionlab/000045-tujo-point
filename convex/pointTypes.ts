import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import { themeKeys, themeKeyValidator, type ThemeKey } from "./constants";
import { rejectPendingQuestRequests } from "./lib/deleteHelpers";
import { slugify } from "./lib/format";
import { sortByOrder } from "./lib/state";

const SORT_ORDER_STEP = 10;

export const upsert = mutation({
  args: {
    id: v.optional(v.id("pointTypes")),
    name: v.string(),
    themeKey: v.optional(themeKeyValidator),
    sortOrder: v.optional(v.number()),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const existingItems = await ctx.db.query("pointTypes").collect();
    const desiredSlug = slugify(args.name);
    const slugInUse = existingItems.find(
      (item) => item.slug === desiredSlug && item._id !== args.id,
    );
    const slug = slugInUse ? `${desiredSlug}-${Date.now().toString().slice(-4)}` : desiredSlug;

    if (args.id) {
      const currentItem = existingItems.find((item) => item._id === args.id);
      if (!currentItem) {
        throw new Error("Point type not found.");
      }

      await ctx.db.patch(args.id, {
        name: args.name,
        slug,
        themeKey: args.themeKey ?? currentItem.themeKey,
        sortOrder: args.sortOrder ?? currentItem.sortOrder,
        isActive: args.isActive,
      });
      return args.id;
    }

    return await ctx.db.insert("pointTypes", {
      name: args.name,
      slug,
      themeKey: args.themeKey ?? getNextThemeKey(existingItems.length),
      sortOrder: args.sortOrder ?? getNextSortOrder(existingItems),
      isActive: args.isActive,
    });
  },
});

export const reorder = mutation({
  args: {
    ids: v.array(v.id("pointTypes")),
  },
  handler: async (ctx, args) => {
    const existingItems = sortByOrder(
      (await ctx.db.query("pointTypes").collect()).filter(
        (item) => item.isActive,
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
        throw new Error("Point type order is invalid.");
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
    id: v.id("pointTypes"),
  },
  handler: async (ctx, args) => {
    const pointType = await ctx.db.get(args.id);
    if (!pointType) {
      throw new Error("point_type_not_found");
    }

    const questIds: Id<"quests">[] = [];
    for await (const quest of ctx.db
      .query("quests")
      .withIndex("by_pointTypeId", (q) => q.eq("pointTypeId", pointType._id))) {
      questIds.push(quest._id);
    }

    for (const questId of questIds) {
      await rejectPendingQuestRequests(ctx, questId);
      await ctx.db.delete(questId);
    }

    const ticketIds: Id<"tickets">[] = [];
    for await (const ticket of ctx.db
      .query("tickets")
      .withIndex("by_pointTypeId", (q) => q.eq("pointTypeId", pointType._id))) {
      ticketIds.push(ticket._id);
    }

    for (const ticketId of ticketIds) {
      await ctx.db.delete(ticketId);
    }

    await ctx.db.delete(pointType._id);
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

function getNextThemeKey(itemCount: number): ThemeKey {
  return themeKeys[itemCount % themeKeys.length];
}
