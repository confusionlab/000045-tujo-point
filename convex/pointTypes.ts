import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { themeKeys, themeKeyValidator, type ThemeKey } from "./constants";
import { slugify } from "./lib/format";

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
    const existingItems = (await ctx.db.query("pointTypes").collect()).filter(
      (item) => item.isActive,
    );
    if (existingItems.length !== args.ids.length) {
      throw new Error("Point type list is out of date. Refresh and try again.");
    }

    const existingIds = new Set(existingItems.map((item) => String(item._id)));
    const proposedIds = new Set(args.ids.map((id) => String(id)));

    if (
      proposedIds.size !== args.ids.length ||
      args.ids.some((id) => !existingIds.has(String(id)))
    ) {
      throw new Error("Point type order is invalid.");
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
    id: v.id("pointTypes"),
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

function getNextThemeKey(itemCount: number): ThemeKey {
  return themeKeys[itemCount % themeKeys.length];
}
