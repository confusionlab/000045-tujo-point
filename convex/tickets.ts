import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { screenTargetValidator, ticketKindValidator } from "./constants";
import { pickRandomTintColor } from "./lib/tintColors";
import { purchaseExtension } from "./lib/screenTimeServer";
import { buildBalanceMap } from "./lib/state";

export const upsert = mutation({
  args: {
    id: v.optional(v.id("tickets")),
    name: v.string(),
    pointTypeId: v.id("pointTypes"),
    costPoints: v.number(),
    ticketKind: ticketKindValidator,
    screenTarget: v.optional(screenTargetValidator),
    grantedMinutes: v.optional(v.number()),
    sortOrder: v.number(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    if (args.id) {
      const existing = await ctx.db.get(args.id);
      if (!existing) {
        throw new Error("ticket_not_found");
      }

      await ctx.db.patch(args.id, {
        name: args.name,
        tintColor: existing.tintColor ?? pickRandomTintColor(),
        pointTypeId: args.pointTypeId,
        costPoints: args.costPoints,
        ticketKind: args.ticketKind,
        screenTarget: args.screenTarget,
        grantedMinutes: args.grantedMinutes,
        sortOrder: args.sortOrder,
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
      sortOrder: args.sortOrder,
      isActive: args.isActive,
    });
  },
});

export const archive = mutation({
  args: {
    id: v.id("tickets"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { isActive: false });
    return { ok: true };
  },
});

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
