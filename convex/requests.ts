import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";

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

    return await insertQuestRequest(ctx, {
      questId: quest._id,
      questNameSnapshot: quest.name,
      pointTypeId: pointType._id,
      pointTypeNameSnapshot: pointType.name,
      rewardPointsSnapshot: quest.rewardPoints,
    });
  },
});

export const completeQuestDirectly = mutation({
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
      await approveRequestDocument(ctx, existing);
      return { ok: true };
    }

    await insertQuestHistory(ctx, {
      deltaPoints: quest.rewardPoints,
      pointTypeId: pointType._id,
      pointTypeNameSnapshot: pointType.name,
      sourceId: String(quest._id),
      sourceNameSnapshot: quest.name,
    });

    return { ok: true };
  },
});

export const completeOneTimeQuestDirectly = mutation({
  args: {
    name: v.string(),
    pointTypeId: v.id("pointTypes"),
    rewardPoints: v.number(),
  },
  handler: async (ctx, args) => {
    const pointType = await ctx.db.get(args.pointTypeId);
    if (!pointType) {
      throw new Error("point_type_not_found");
    }

    await insertQuestHistory(ctx, {
      deltaPoints: args.rewardPoints,
      pointTypeId: pointType._id,
      pointTypeNameSnapshot: pointType.name,
      sourceId: `manual-parent:${Date.now()}`,
      sourceNameSnapshot: args.name,
    });

    return { ok: true };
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

    await approveRequestDocument(ctx, request);

    return { ok: true };
  },
});

async function insertQuestRequest(
  ctx: MutationCtx,
  args: {
    questId: Id<"quests">;
    questNameSnapshot: string;
    pointTypeId: Id<"pointTypes">;
    pointTypeNameSnapshot: string;
    rewardPointsSnapshot: number;
  },
) {
  return await ctx.db.insert("questRequests", {
    questId: args.questId,
    questNameSnapshot: args.questNameSnapshot,
    pointTypeId: args.pointTypeId,
    pointTypeNameSnapshot: args.pointTypeNameSnapshot,
    rewardPointsSnapshot: args.rewardPointsSnapshot,
    status: "pending",
    requestedAt: Date.now(),
  });
}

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

async function approveRequestDocument(
  ctx: MutationCtx,
  request: Doc<"questRequests">,
) {
  await insertQuestHistory(ctx, {
    deltaPoints: request.rewardPointsSnapshot,
    pointTypeId: request.pointTypeId,
    pointTypeNameSnapshot: request.pointTypeNameSnapshot,
    sourceId: String(request.questId),
    sourceNameSnapshot: request.questNameSnapshot,
  });

  await ctx.db.patch(request._id, {
    status: "approved",
    resolvedAt: Date.now(),
  });
}

async function insertQuestHistory(
  ctx: MutationCtx,
  args: {
    deltaPoints: number;
    pointTypeId: Id<"pointTypes">;
    pointTypeNameSnapshot: string;
    sourceId: string;
    sourceNameSnapshot: string;
  },
) {
  await ctx.db.insert("pointEventHistory", {
    occurredAt: Date.now(),
    eventKind: "questApproved",
    sourceType: "quest",
    sourceId: args.sourceId,
    sourceNameSnapshot: args.sourceNameSnapshot,
    pointTypeId: args.pointTypeId,
    pointTypeNameSnapshot: args.pointTypeNameSnapshot,
    deltaPoints: args.deltaPoints,
  });
}
