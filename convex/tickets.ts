import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import { screenTargetValidator, ticketKindValidator } from "./constants";
import { pickRandomTintColor } from "./lib/tintColors";
import { purchaseExtension } from "./lib/screenTimeServer";
import { buildBalanceMap, sortByOrder } from "./lib/state";

const SORT_ORDER_STEP = 10;
const EXTENSION_SORT_BASE = 1_000;

export const upsert = mutation({
  args: {
    id: v.optional(v.id("tickets")),
    name: v.string(),
    pointTypeId: v.id("pointTypes"),
    costPoints: v.number(),
    ticketKind: ticketKindValidator,
    screenTarget: v.optional(screenTargetValidator),
    grantedMinutes: v.optional(v.number()),
    sortOrder: v.optional(v.number()),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const [existingItems, pointType] = await Promise.all([
      ctx.db.query("tickets").collect(),
      ctx.db.get(args.pointTypeId),
    ]);

    if (!pointType) {
      throw new Error("point_type_not_found");
    }

    if (args.id) {
      const existing = existingItems.find((item) => item._id === args.id);
      if (!existing) {
        throw new Error("ticket_not_found");
      }

      const movedGenericCategory =
        args.ticketKind === "generic" &&
        (existing.ticketKind !== "generic" ||
          existing.pointTypeId !== args.pointTypeId ||
          (!existing.isActive && args.isActive));
      const movedExtensionCategory =
        args.ticketKind === "screen_time_extension" &&
        (existing.ticketKind !== "screen_time_extension" ||
          existing.screenTarget !== args.screenTarget ||
          (!existing.isActive && args.isActive));

      await ctx.db.patch(args.id, {
        name: args.name,
        tintColor: existing.tintColor ?? pickRandomTintColor(),
        pointTypeId: args.pointTypeId,
        costPoints: args.costPoints,
        ticketKind: args.ticketKind,
        screenTarget: args.screenTarget,
        grantedMinutes: args.grantedMinutes,
        sortOrder:
          args.sortOrder ??
          (movedGenericCategory || movedExtensionCategory
            ? getNextSortOrder(existingItems, args.ticketKind, args.pointTypeId)
            : existing.sortOrder),
        isActive: args.isActive,
      });
      return args.id;
    }

    return await ctx.db.insert("tickets", {
      name: args.name,
      tintColor: pickRandomTintColor(),
      pointTypeId: args.pointTypeId,
      costPoints: args.costPoints,
      ticketKind: args.ticketKind,
      screenTarget: args.screenTarget,
      grantedMinutes: args.grantedMinutes,
      sortOrder:
        args.sortOrder ??
        getNextSortOrder(existingItems, args.ticketKind, args.pointTypeId),
      isActive: args.isActive,
    });
  },
});

export const reorder = mutation({
  args: {
    pointTypeId: v.id("pointTypes"),
    ids: v.array(v.id("tickets")),
  },
  handler: async (ctx, args) => {
    const existingItems = await ctx.db.query("tickets").collect();
    const genericItems = sortByOrder(
      existingItems.filter(
        (item) =>
          item.isActive &&
          item.ticketKind === "generic" &&
          item.pointTypeId === args.pointTypeId,
      ),
    );
    const genericItemsById = new Map(
      genericItems.map((item) => [String(item._id), item] as const),
    );
    const submittedIds = new Set<string>();

    for (const id of args.ids) {
      const normalizedId = String(id);
      if (
        submittedIds.has(normalizedId) ||
        !genericItemsById.has(normalizedId)
      ) {
        throw new Error("Ticket order is invalid.");
      }

      submittedIds.add(normalizedId);
    }

    const orderedGenericItems = [
      ...args.ids.map((id) => genericItemsById.get(String(id))!),
      ...genericItems.filter((item) => !submittedIds.has(String(item._id))),
    ];

    for (const [index, ticket] of orderedGenericItems.entries()) {
      await ctx.db.patch(ticket._id, {
        sortOrder: (index + 1) * SORT_ORDER_STEP,
      });
    }

    return { ok: true };
  },
});

export const remove = mutation({
  args: {
    id: v.id("tickets"),
  },
  handler: async (ctx, args) => {
    const ticket = await ctx.db.get(args.id);
    if (!ticket) {
      return { ok: true };
    }

    await ctx.db.delete(ticket._id);
    return { ok: true };
  },
});

function getNextSortOrder(
  items: Array<{
    isActive: boolean;
    pointTypeId: Id<"pointTypes">;
    screenTarget?: "youtube" | "geometry_dash";
    sortOrder: number;
    ticketKind: "generic" | "screen_time_extension";
  }>,
  ticketKind: "generic" | "screen_time_extension",
  pointTypeId: Id<"pointTypes">,
) {
  const relevantItems = items.filter(
    (item) =>
      item.isActive &&
      item.ticketKind === ticketKind &&
      (ticketKind === "screen_time_extension" || item.pointTypeId === pointTypeId),
  );
  const baseSortOrder =
    ticketKind === "screen_time_extension" ? EXTENSION_SORT_BASE : 0;
  const maxSortOrder = relevantItems.reduce(
    (currentMax, item) => Math.max(currentMax, item.sortOrder),
    baseSortOrder,
  );

  return maxSortOrder + SORT_ORDER_STEP;
}
export const useTicket = mutation({
  args: {
    ticketId: v.id("tickets"),
  },
  handler: async (ctx, args) => {
    const [ticket, pointType, history] = await Promise.all([
      ctx.db.get(args.ticketId),
      (async () => {
        const selectedTicket = await ctx.db.get(args.ticketId);
        return selectedTicket ? await ctx.db.get(selectedTicket.pointTypeId) : null;
      })(),
      ctx.db.query("pointEventHistory").collect(),
    ]);

    if (!ticket || !ticket.isActive) {
      throw new Error("ticket_not_found");
    }

    if (!pointType) {
      throw new Error("point_type_not_found");
    }

    const balances = buildBalanceMap(history);
    const balance = balances.get(ticket.pointTypeId) ?? 0;

    if (balance < ticket.costPoints) {
      throw new Error("insufficient_points");
    }

    if (ticket.ticketKind === "screen_time_extension") {
      if (!ticket.screenTarget) {
        throw new Error("screen_target_required");
      }

      return await purchaseExtension(ctx, ticket.screenTarget, ticket._id);
    }

    await ctx.db.insert("pointEventHistory", {
      occurredAt: Date.now(),
      eventKind: "ticketUsed",
      sourceType: "ticket",
      sourceId: String(ticket._id),
      sourceNameSnapshot: ticket.name,
      pointTypeId: pointType._id,
      pointTypeNameSnapshot: pointType.name,
      deltaPoints: -ticket.costPoints,
    });

    return { ok: true };
  },
});
