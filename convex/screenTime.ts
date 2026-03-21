import { v } from "convex/values";
import { internalMutation, internalQuery, mutation } from "./_generated/server";
import { DEFAULT_TIMEZONE, screenTargetValidator } from "./constants";
import { getLocalDateKey } from "./lib/date";
import {
  buildAdapterState,
  createOrPatchDailyState,
  getDailyState,
  getPolicyOrThrow,
  purchaseExtension,
} from "./lib/screenTimeServer";

export const updatePolicy = mutation({
  args: {
    id: v.id("screenTimePolicies"),
    displayName: v.string(),
    baseDailyMinutes: v.number(),
    timezone: v.string(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      displayName: args.displayName,
      baseDailyMinutes: args.baseDailyMinutes,
      timezone: args.timezone,
      isActive: args.isActive,
      breakIntervalMinutes: 18,
      breakDurationMinutes: 2,
    });

    return args.id;
  },
});

export const getAdapterStateInternal = internalQuery({
  args: {
    target: screenTargetValidator,
  },
  handler: async (ctx, args) => {
    return await buildAdapterState(ctx, args.target);
  },
});

export const recordUsageInternal = internalMutation({
  args: {
    target: screenTargetValidator,
    bucketKey: v.string(),
    seconds: v.number(),
  },
  handler: async (ctx, args) => {
    const policy = await getPolicyOrThrow(ctx, args.target);
    const localDate = getLocalDateKey(Date.now(), policy.timezone || DEFAULT_TIMEZONE);

    const existingBucket = await ctx.db
      .query("screenTimeUsageBuckets")
      .withIndex("by_target_localDate_bucket", (q: any) =>
        q.eq("target", args.target)
          .eq("localDate", localDate)
          .eq("bucketKey", args.bucketKey),
      )
      .first();

    if (!existingBucket) {
      await ctx.db.insert("screenTimeUsageBuckets", {
        target: args.target,
        localDate,
        bucketKey: args.bucketKey,
        seconds: args.seconds,
        receivedAt: Date.now(),
      });

      const currentState = await getDailyState(ctx, args.target, localDate);
      await createOrPatchDailyState(ctx, args.target, localDate, {
        activeUsedSeconds: (currentState?.activeUsedSeconds ?? 0) + args.seconds,
      });
    }

    return await buildAdapterState(ctx, args.target);
  },
});

export const purchaseExtensionInternal = internalMutation({
  args: {
    target: screenTargetValidator,
    ticketId: v.optional(v.id("tickets")),
  },
  handler: async (ctx, args) => {
    return await purchaseExtension(ctx, args.target, args.ticketId);
  },
});
