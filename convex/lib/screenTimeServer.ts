import type { Id } from "../_generated/dataModel";
import { DEFAULT_TIMEZONE, type ScreenTarget } from "../constants";
import { getLocalDateKey } from "./date";
import { buildBalanceMap } from "./state";

export async function getPolicyOrThrow(ctx: any, target: ScreenTarget) {
  const policy = await ctx.db
    .query("screenTimePolicies")
    .withIndex("by_target", (q: any) => q.eq("target", target))
    .first();

  if (!policy) {
    throw new Error("screen_time_policy_not_found");
  }

  return policy;
}

export async function getDailyState(
  ctx: any,
  target: ScreenTarget,
  localDate: string,
) {
  return await ctx.db
    .query("screenTimeDailyState")
    .withIndex("by_target_localDate", (q: any) =>
      q.eq("target", target).eq("localDate", localDate),
    )
    .first();
}

export async function createOrPatchDailyState(
  ctx: any,
  target: ScreenTarget,
  localDate: string,
  patch: { activeUsedSeconds?: number; extraGrantedMinutes?: number },
) {
  const existing = await getDailyState(ctx, target, localDate);
  const now = Date.now();

  if (existing) {
    await ctx.db.patch(existing._id, {
      activeUsedSeconds: patch.activeUsedSeconds ?? existing.activeUsedSeconds,
      extraGrantedMinutes: patch.extraGrantedMinutes ?? existing.extraGrantedMinutes,
      updatedAt: now,
    });
    return await ctx.db.get(existing._id);
  }

  const insertedId = await ctx.db.insert("screenTimeDailyState", {
    target,
    localDate,
    activeUsedSeconds: patch.activeUsedSeconds ?? 0,
    extraGrantedMinutes: patch.extraGrantedMinutes ?? 0,
    updatedAt: now,
  });

  return await ctx.db.get(insertedId);
}

export async function buildAdapterState(ctx: any, target: ScreenTarget) {
  const policy = await getPolicyOrThrow(ctx, target);
  const localDate = getLocalDateKey(Date.now(), policy.timezone || DEFAULT_TIMEZONE);
  const dailyState = await getDailyState(ctx, target, localDate);
  const tickets = await ctx.db.query("tickets").collect();

  const activeTicket =
    tickets.find(
      (ticket: any) =>
        ticket.isActive &&
        ticket.ticketKind === "screen_time_extension" &&
        ticket.screenTarget === target,
    ) ?? null;

  const allowedSeconds =
    policy.baseDailyMinutes * 60 + (dailyState?.extraGrantedMinutes ?? 0) * 60;
  const activeUsedSeconds = dailyState?.activeUsedSeconds ?? 0;

  return {
    target,
    displayName: policy.displayName,
    timezone: policy.timezone,
    localDate,
    isActive: policy.isActive,
    breakIntervalMinutes: policy.breakIntervalMinutes,
    breakDurationMinutes: policy.breakDurationMinutes,
    baseDailyMinutes: policy.baseDailyMinutes,
    activeUsedSeconds,
    extraGrantedMinutes: dailyState?.extraGrantedMinutes ?? 0,
    remainingSeconds: Math.max(0, allowedSeconds - activeUsedSeconds),
    purchaseTicket: policy.isActive && activeTicket
      ? {
          id: activeTicket._id,
          name: activeTicket.name,
          costPoints: activeTicket.costPoints,
          grantedMinutes: activeTicket.grantedMinutes ?? 0,
          pointTypeId: activeTicket.pointTypeId,
        }
      : null,
  };
}

export async function purchaseExtension(
  ctx: any,
  target: ScreenTarget,
  ticketId?: Id<"tickets">,
) {
  const tickets = await ctx.db.query("tickets").collect();
  const ticket =
    (ticketId
      ? tickets.find((item: any) => item._id === ticketId)
      : tickets.find(
          (item: any) =>
            item.isActive &&
            item.ticketKind === "screen_time_extension" &&
            item.screenTarget === target,
        )) ?? null;

  if (!ticket) {
    throw new Error("screen_time_ticket_not_found");
  }

  if (!ticket.isActive || ticket.ticketKind !== "screen_time_extension") {
    throw new Error("ticket_not_active");
  }

  const [history, pointType] = await Promise.all([
    ctx.db.query("pointEventHistory").collect(),
    ctx.db.get(ticket.pointTypeId),
  ]);

  if (!pointType) {
    throw new Error("point_type_not_found");
  }

  const balances = buildBalanceMap(history);
  const balance = balances.get(ticket.pointTypeId) ?? 0;
  if (balance < ticket.costPoints) {
    throw new Error("insufficient_points");
  }

  const policy = await getPolicyOrThrow(ctx, target);
  if (!policy.isActive) {
    throw new Error("screen_time_inactive");
  }
  const localDate = getLocalDateKey(Date.now(), policy.timezone || DEFAULT_TIMEZONE);
  const dailyState = await getDailyState(ctx, target, localDate);
  const occurredAt = Date.now();

  await ctx.db.insert("pointEventHistory", {
    occurredAt,
    eventKind: "ticketUsed",
    sourceType: "ticket",
    sourceId: String(ticket._id),
    sourceNameSnapshot: ticket.name,
    pointTypeId: ticket.pointTypeId,
    pointTypeNameSnapshot: pointType.name,
    deltaPoints: -ticket.costPoints,
  });

  await ctx.db.insert("screenTimeExtensionGrants", {
    occurredAt,
    target,
    localDate,
    ticketId: ticket._id,
    ticketNameSnapshot: ticket.name,
    costPointsSnapshot: ticket.costPoints,
    grantedMinutes: ticket.grantedMinutes ?? 0,
  });

  await createOrPatchDailyState(ctx, target, localDate, {
    activeUsedSeconds: dailyState?.activeUsedSeconds ?? 0,
    extraGrantedMinutes:
      (dailyState?.extraGrantedMinutes ?? 0) + (ticket.grantedMinutes ?? 0),
  });

  return await buildAdapterState(ctx, target);
}
