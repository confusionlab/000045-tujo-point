import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { DEFAULT_TIMEZONE, weekdayKeys, type ScreenTarget, type WeekdayKey } from "../constants";
import { getLocalDateKey } from "./date";

type ScreenTimeReadCtx = QueryCtx | MutationCtx;
type DailyMinutesByWeekday = Record<WeekdayKey, number>;
type ScreenTimePolicyLimitFields = {
  baseDailyMinutes: number;
  dailyMinutesByWeekday?: DailyMinutesByWeekday;
};

async function getPointBalance(
  ctx: ScreenTimeReadCtx,
  pointTypeId: Id<"pointTypes">,
) {
  let balance = 0;

  for await (const event of ctx.db
    .query("pointEventHistory")
    .withIndex("by_pointTypeId_occurredAt", (q) => q.eq("pointTypeId", pointTypeId))) {
    balance += event.deltaPoints;
  }

  return balance;
}

async function buildPurchaseTicketSnapshot(
  ctx: ScreenTimeReadCtx,
  ticket: {
    _id: Id<"tickets">;
    name: string;
    costPoints: number;
    grantedMinutes?: number;
    pointTypeId: Id<"pointTypes">;
  },
  remainingSeconds: number,
) {
  const pointType = await ctx.db.get(ticket.pointTypeId);
  if (!pointType) {
    throw new Error("point_type_not_found");
  }

  return {
    id: ticket._id,
    name: ticket.name,
    costPoints: ticket.costPoints,
    grantedMinutes: ticket.grantedMinutes ?? 0,
    pointTypeId: ticket.pointTypeId,
    pointTypeName: pointType.name,
    pointBalance: await getPointBalance(ctx, ticket.pointTypeId),
    isAvailable: remainingSeconds <= 0,
  };
}

export async function getPolicyOrThrow(ctx: ScreenTimeReadCtx, target: ScreenTarget) {
  const policy = await ctx.db
    .query("screenTimePolicies")
    .withIndex("by_target", (q) => q.eq("target", target))
    .first();

  if (!policy) {
    throw new Error("screen_time_policy_not_found");
  }

  return policy;
}

export async function getDailyState(
  ctx: ScreenTimeReadCtx,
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

export function normalizeDailyMinutesByWeekday(
  policy: ScreenTimePolicyLimitFields,
): DailyMinutesByWeekday {
  const fallback = Math.max(0, Math.floor(policy.baseDailyMinutes));

  return weekdayKeys.reduce((limits, weekday) => {
    limits[weekday] = Math.max(
      0,
      Math.floor(policy.dailyMinutesByWeekday?.[weekday] ?? fallback),
    );
    return limits;
  }, {} as DailyMinutesByWeekday);
}

export function getWeekdayKeyForLocalDate(localDate: string): WeekdayKey {
  const [year = "0", month = "1", day = "1"] = localDate.split("-");
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const weekdayIndex = date.getUTCDay();

  switch (weekdayIndex) {
    case 0:
      return "sunday";
    case 1:
      return "monday";
    case 2:
      return "tuesday";
    case 3:
      return "wednesday";
    case 4:
      return "thursday";
    case 5:
      return "friday";
    case 6:
    default:
      return "saturday";
  }
}

export function getDailyLimitMinutes(
  policy: ScreenTimePolicyLimitFields,
  localDate: string,
) {
  return normalizeDailyMinutesByWeekday(policy)[getWeekdayKeyForLocalDate(localDate)];
}

export async function createOrPatchDailyState(
  ctx: MutationCtx,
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

export async function buildAdapterState(ctx: ScreenTimeReadCtx, target: ScreenTarget) {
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

  const dailyMinutesByWeekday = normalizeDailyMinutesByWeekday(policy);
  const baseDailyMinutes = dailyMinutesByWeekday[getWeekdayKeyForLocalDate(localDate)];
  const allowedSeconds =
    baseDailyMinutes * 60 + (dailyState?.extraGrantedMinutes ?? 0) * 60;
  const activeUsedSeconds = dailyState?.activeUsedSeconds ?? 0;
  const remainingSeconds = Math.max(0, allowedSeconds - activeUsedSeconds);
  const purchaseTicket =
    policy.isActive && activeTicket
      ? await buildPurchaseTicketSnapshot(ctx, activeTicket, remainingSeconds)
      : null;

  return {
    target,
    displayName: policy.displayName,
    timezone: policy.timezone,
    localDate,
    isActive: policy.isActive,
    breakIntervalMinutes: policy.breakIntervalMinutes,
    breakDurationMinutes: policy.breakDurationMinutes,
    baseDailyMinutes,
    dailyMinutesByWeekday,
    activeUsedSeconds,
    extraGrantedMinutes: dailyState?.extraGrantedMinutes ?? 0,
    remainingSeconds,
    purchaseTicket,
  };
}

async function getExtensionTicketForTarget(
  ctx: ScreenTimeReadCtx,
  target: ScreenTarget,
  ticketId?: Id<"tickets">,
) {
  const tickets = await ctx.db.query("tickets").collect();

  if (ticketId) {
    return tickets.find((item) => item._id === ticketId) ?? null;
  }

  const matchingTickets = tickets.filter(
    (item) =>
      item.ticketKind === "screen_time_extension" &&
      item.screenTarget === target,
  );

  return matchingTickets.find((item) => item.isActive) ?? matchingTickets[0] ?? null;
}

export async function purchaseExtension(
  ctx: MutationCtx,
  target: ScreenTarget,
  ticketId?: Id<"tickets">,
) {
  const ticket = await getExtensionTicketForTarget(ctx, target, ticketId);

  if (!ticket) {
    throw new Error("screen_time_ticket_not_found");
  }

  if (!ticket.isActive || ticket.ticketKind !== "screen_time_extension") {
    throw new Error("ticket_not_active");
  }

  const pointType = await ctx.db.get(ticket.pointTypeId);
  if (!pointType) {
    throw new Error("point_type_not_found");
  }

  const balance = await getPointBalance(ctx, ticket.pointTypeId);
  if (balance < ticket.costPoints) {
    throw new Error("insufficient_points");
  }

  const policy = await getPolicyOrThrow(ctx, target);
  if (!policy.isActive) {
    throw new Error("screen_time_inactive");
  }
  const localDate = getLocalDateKey(Date.now(), policy.timezone || DEFAULT_TIMEZONE);
  const dailyState = await getDailyState(ctx, target, localDate);
  const baseDailyMinutes = getDailyLimitMinutes(policy, localDate);
  const allowedSeconds =
    baseDailyMinutes * 60 + (dailyState?.extraGrantedMinutes ?? 0) * 60;
  const activeUsedSeconds = dailyState?.activeUsedSeconds ?? 0;
  const remainingSeconds = Math.max(0, allowedSeconds - activeUsedSeconds);
  if (remainingSeconds > 0) {
    throw new Error("daily_limit_not_reached");
  }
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

export async function grantManualExtension(
  ctx: MutationCtx,
  target: ScreenTarget,
  grantedMinutes: number,
) {
  const ticket = await getExtensionTicketForTarget(ctx, target);
  if (!ticket) {
    throw new Error("screen_time_ticket_not_found");
  }

  const policy = await getPolicyOrThrow(ctx, target);
  if (!policy.isActive) {
    throw new Error("screen_time_inactive");
  }

  const occurredAt = Date.now();
  const localDate = getLocalDateKey(occurredAt, policy.timezone || DEFAULT_TIMEZONE);
  const dailyState = await getDailyState(ctx, target, localDate);

  await ctx.db.insert("screenTimeExtensionGrants", {
    occurredAt,
    target,
    localDate,
    ticketId: ticket._id,
    ticketNameSnapshot: `${policy.displayName} manual grant`,
    costPointsSnapshot: 0,
    grantedMinutes,
  });

  await createOrPatchDailyState(ctx, target, localDate, {
    activeUsedSeconds: dailyState?.activeUsedSeconds ?? 0,
    extraGrantedMinutes:
      (dailyState?.extraGrantedMinutes ?? 0) + grantedMinutes,
  });

  return await buildAdapterState(ctx, target);
}
