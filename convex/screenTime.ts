import { v } from "convex/values";
import { internalMutation, internalQuery, mutation } from "./_generated/server";
import {
  DEFAULT_TIMEZONE,
  dailyMinutesByWeekdayValidator,
  screenTargetValidator,
} from "./constants";
import { getLocalDateKey } from "./lib/date";
import {
  buildAdapterState,
  createOrPatchDailyState,
  grantManualExtension as grantManualExtensionMinutes,
  getDailyState,
  getPolicyOrThrow,
  purchaseExtension,
} from "./lib/screenTimeServer";

const MANUAL_EXTENSION_MINUTES = 15;

export const updatePolicy = mutation({
  args: {
    id: v.id("screenTimePolicies"),
    displayName: v.string(),
    dailyMinutesByWeekday: dailyMinutesByWeekdayValidator,
    timezone: v.string(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      displayName: args.displayName,
      baseDailyMinutes: args.dailyMinutesByWeekday.monday,
      dailyMinutesByWeekday: args.dailyMinutesByWeekday,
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
    bucketStartedAt: v.optional(v.number()),
    seconds: v.number(),
  },
  handler: async (ctx, args) => {
    const reportedSeconds = Math.max(0, Math.floor(args.seconds));
    if (reportedSeconds === 0) {
      return await buildAdapterState(ctx, args.target);
    }

    const policy = await getPolicyOrThrow(ctx, args.target);
    const usageTimestamp = args.bucketStartedAt ?? Date.now();
    const localDate = getLocalDateKey(usageTimestamp, policy.timezone || DEFAULT_TIMEZONE);

    const existingBucket = await ctx.db
      .query("screenTimeUsageBuckets")
      .withIndex("by_target_localDate_bucket", (q: any) =>
        q.eq("target", args.target)
          .eq("localDate", localDate)
          .eq("bucketKey", args.bucketKey),
      )
      .first();

    const currentState = await getDailyState(ctx, args.target, localDate);

    if (!existingBucket) {
      await ctx.db.insert("screenTimeUsageBuckets", {
        target: args.target,
        localDate,
        bucketKey: args.bucketKey,
        seconds: reportedSeconds,
        receivedAt: Date.now(),
      });

      await createOrPatchDailyState(ctx, args.target, localDate, {
        activeUsedSeconds: (currentState?.activeUsedSeconds ?? 0) + reportedSeconds,
      });
      return await buildAdapterState(ctx, args.target);
    }

    const additionalSeconds = Math.max(0, reportedSeconds - existingBucket.seconds);
    if (additionalSeconds > 0) {
      await ctx.db.patch(existingBucket._id, {
        seconds: reportedSeconds,
        receivedAt: Date.now(),
      });

      await createOrPatchDailyState(ctx, args.target, localDate, {
        activeUsedSeconds:
          (currentState?.activeUsedSeconds ?? 0) + additionalSeconds,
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

export const grantManualExtension = mutation({
  args: {
    target: screenTargetValidator,
  },
  handler: async (ctx, args) => {
    return await grantManualExtensionMinutes(
      ctx,
      args.target,
      MANUAL_EXTENSION_MINUTES,
    );
  },
});
