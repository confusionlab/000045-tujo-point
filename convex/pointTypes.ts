import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { themeKeyValidator } from "./constants";
import { slugify } from "./lib/format";

export const upsert = mutation({
  args: {
    id: v.optional(v.id("pointTypes")),
    name: v.string(),
    themeKey: themeKeyValidator,
    sortOrder: v.number(),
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
      await ctx.db.patch(args.id, {
        name: args.name,
        slug,
        themeKey: args.themeKey,
        sortOrder: args.sortOrder,
        isActive: args.isActive,
      });
      return args.id;
    }

    return await ctx.db.insert("pointTypes", {
      name: args.name,
      slug,
      themeKey: args.themeKey,
      sortOrder: args.sortOrder,
      isActive: args.isActive,
    });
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
