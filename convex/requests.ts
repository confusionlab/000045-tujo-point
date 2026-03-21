import { v } from "convex/values";
import { mutation } from "./_generated/server";

export const submitQuest = mutation({
  args: {
    questId: v.id("quests"),
  },
  handler: async (ctx, args) => {
    const quest = await ctx.db.get(args.questId);
    if (!quest || !quest.isActive) {
      throw new Error("quest_not_found");
    }

    const pointType = await ctx.db.get(quest.pointTypeId);
    if (!pointType) {
      throw new Error("point_type_not_found");
    }

    const existing = await ctx.db
      .query("questRequests")
      .withIndex("by_quest_status", (q) =>
        q.eq("questId", args.questId).eq("status", "pending"),
      )
      .first();

    if (existing) {
      throw new Error("request_already_pending");
    }

    return await ctx.db.insert("questRequests", {
      questId: quest._id,
      questNameSnapshot: quest.name,
      pointTypeId: pointType._id,
      pointTypeNameSnapshot: pointType.name,
      rewardPointsSnapshot: quest.rewardPoints,
      status: "pending",
      requestedAt: Date.now(),
    });
  },
});

export const cancel = mutation({
  args: {
    requestId: v.id("questRequests"),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request || request.status !== "pending") {
      throw new Error("request_not_pending");
    }

    await ctx.db.patch(request._id, {
      status: "rejected",
      resolvedAt: Date.now(),
    });

    return { ok: true };
  },
});

export const approve = mutation({
  args: {
    requestId: v.id("questRequests"),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request || request.status !== "pending") {
      throw new Error("request_not_pending");
    }

    await ctx.db.insert("pointEventHistory", {
      occurredAt: Date.now(),
      eventKind: "questApproved",
      sourceType: "quest",
      sourceId: String(request.questId),
      sourceNameSnapshot: request.questNameSnapshot,
      pointTypeId: request.pointTypeId,
      pointTypeNameSnapshot: request.pointTypeNameSnapshot,
      deltaPoints: request.rewardPointsSnapshot,
    });

    await ctx.db.patch(request._id, {
      status: "approved",
      resolvedAt: Date.now(),
    });

    return { ok: true };
  },
});

export const reject = mutation({
  args: {
    requestId: v.id("questRequests"),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request || request.status !== "pending") {
      throw new Error("request_not_pending");
    }

    await ctx.db.patch(request._id, {
      status: "rejected",
      resolvedAt: Date.now(),
    });

    return { ok: true };
  },
});
