import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  pointEventKindValidator,
  dailyMinutesByWeekdayValidator,
  requestStatusValidator,
  screenTargetValidator,
  sourceTypeValidator,
  themeKeyValidator,
  tintColorValidator,
  ticketKindValidator,
} from "./constants";

export default defineSchema({
  pointTypes: defineTable({
    name: v.string(),
    slug: v.string(),
    themeKey: themeKeyValidator,
    sortOrder: v.number(),
    isActive: v.boolean(),
  }).index("by_slug", ["slug"]),

  quests: defineTable({
    seedKey: v.optional(v.string()),
    name: v.string(),
    tintColor: v.optional(tintColorValidator),
    pointTypeId: v.id("pointTypes"),
    rewardPoints: v.number(),
    sortOrder: v.number(),
    isActive: v.boolean(),
  })
    .index("by_seedKey", ["seedKey"])
    .index("by_pointTypeId", ["pointTypeId"]),

  tickets: defineTable({
    seedKey: v.optional(v.string()),
    name: v.string(),
    tintColor: v.optional(tintColorValidator),
    pointTypeId: v.id("pointTypes"),
    costPoints: v.number(),
    ticketKind: ticketKindValidator,
    screenTarget: v.optional(screenTargetValidator),
    grantedMinutes: v.optional(v.number()),
    sortOrder: v.number(),
    isActive: v.boolean(),
  })
    .index("by_seedKey", ["seedKey"])
    .index("by_pointTypeId", ["pointTypeId"]),

  questRequests: defineTable({
    questId: v.id("quests"),
    questNameSnapshot: v.string(),
    pointTypeId: v.id("pointTypes"),
    pointTypeNameSnapshot: v.string(),
    rewardPointsSnapshot: v.number(),
    status: requestStatusValidator,
    requestedAt: v.number(),
    resolvedAt: v.optional(v.number()),
  })
    .index("by_status_requestedAt", ["status", "requestedAt"])
    .index("by_quest_status", ["questId", "status"]),

  pointEventHistory: defineTable({
    occurredAt: v.number(),
    eventKind: pointEventKindValidator,
    sourceType: sourceTypeValidator,
    sourceId: v.string(),
    sourceNameSnapshot: v.string(),
    pointTypeId: v.id("pointTypes"),
    pointTypeNameSnapshot: v.string(),
    deltaPoints: v.number(),
  })
    .index("by_occurredAt", ["occurredAt"])
    .index("by_pointTypeId_occurredAt", ["pointTypeId", "occurredAt"]),

  screenTimePolicies: defineTable({
    target: screenTargetValidator,
    displayName: v.string(),
    baseDailyMinutes: v.number(),
    dailyMinutesByWeekday: v.optional(dailyMinutesByWeekdayValidator),
    breakIntervalMinutes: v.number(),
    breakDurationMinutes: v.number(),
    timezone: v.string(),
    isActive: v.boolean(),
  }).index("by_target", ["target"]),

  screenTimeDailyState: defineTable({
    target: screenTargetValidator,
    localDate: v.string(),
    activeUsedSeconds: v.number(),
    extraGrantedMinutes: v.number(),
    updatedAt: v.number(),
  }).index("by_target_localDate", ["target", "localDate"]),

  screenTimeExtensionGrants: defineTable({
    occurredAt: v.number(),
    target: screenTargetValidator,
    localDate: v.string(),
    ticketId: v.id("tickets"),
    ticketNameSnapshot: v.string(),
    costPointsSnapshot: v.number(),
    grantedMinutes: v.number(),
  }).index("by_target_localDate", ["target", "localDate"]),

  screenTimeUsageBuckets: defineTable({
    target: screenTargetValidator,
    localDate: v.string(),
    bucketKey: v.string(),
    seconds: v.number(),
    receivedAt: v.number(),
  })
    .index("by_target_localDate_bucket", ["target", "localDate", "bucketKey"])
    .index("by_target_localDate_receivedAt", ["target", "localDate", "receivedAt"]),
});
