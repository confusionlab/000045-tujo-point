import { query, type QueryCtx } from "./_generated/server";
import { DEFAULT_TIMEZONE, type ScreenTarget } from "./constants";
import { getLocalDateKey, getRecentLocalDateKeys } from "./lib/date";
import {
  getDailyLimitMinutes,
  normalizeDailyMinutesByWeekday,
} from "./lib/screenTimeServer";
import { buildBalanceMap, sortByOrder } from "./lib/state";

async function getLastUsageReportedAt(
  ctx: QueryCtx,
  target: ScreenTarget,
  timezone: string,
  now: number,
) {
  const recentLocalDateKeys = getRecentLocalDateKeys(now, timezone, 2);
  const recentBuckets = await Promise.all(
    recentLocalDateKeys.map((localDate) =>
      ctx.db
        .query("screenTimeUsageBuckets")
        // Activity should follow the most recently received usage update,
        // not the newest bucket window, because delayed/offline syncs can
        // land on older buckets while active time is still increasing.
        .withIndex("by_target_localDate_receivedAt", (q) =>
          q.eq("target", target).eq("localDate", localDate),
        )
        .order("desc")
        .first(),
    ),
  );

  return recentBuckets.reduce<number | null>((latest, bucket) => {
    if (!bucket) {
      return latest;
    }

    if (latest === null || bucket.receivedAt > latest) {
      return bucket.receivedAt;
    }

    return latest;
  }, null);
}

export const child = query({
  args: {},
  handler: async (ctx) => {
    const [
      pointTypes,
      quests,
      tickets,
      requests,
      history,
      policies,
      dailyStates,
    ] = await Promise.all([
      ctx.db.query("pointTypes").collect(),
      ctx.db.query("quests").collect(),
      ctx.db.query("tickets").collect(),
      ctx.db.query("questRequests").collect(),
      ctx.db.query("pointEventHistory").collect(),
      ctx.db.query("screenTimePolicies").collect(),
      ctx.db.query("screenTimeDailyState").collect(),
    ]);

    const activePointTypes = sortByOrder(pointTypes.filter((item) => item.isActive));
    const activeQuests = sortByOrder(quests.filter((item) => item.isActive));
    const activeTickets = sortByOrder(tickets.filter((item) => item.isActive));
    const questTintById = new Map(quests.map((quest) => [String(quest._id), quest.tintColor] as const));
    const ticketTintById = new Map(
      tickets.map((ticket) => [String(ticket._id), ticket.tintColor] as const),
    );
    const pendingRequestsByQuestId = new Map(
      requests
        .filter((item) => item.status === "pending")
        .map((item) => [item.questId, item] as const),
    );

    const balances = buildBalanceMap(history);
    const now = Date.now();
    const last30DayKeys = getRecentLocalDateKeys(now, DEFAULT_TIMEZONE, 30);
    const last30DayKeySet = new Set(last30DayKeys);
    const earningsByPointTypeAndDay = new Map<string, number>();

    for (const event of history) {
      if (event.deltaPoints <= 0) {
        continue;
      }

      const dateKey = getLocalDateKey(event.occurredAt, DEFAULT_TIMEZONE);
      if (!last30DayKeySet.has(dateKey)) {
        continue;
      }

      const bucketKey = `${event.pointTypeId}:${dateKey}`;
      earningsByPointTypeAndDay.set(
        bucketKey,
        (earningsByPointTypeAndDay.get(bucketKey) ?? 0) + event.deltaPoints,
      );
    }

    const screenTime = policies
      .filter((policy) => policy.isActive)
      .map((policy) => {
        const localDate = getLocalDateKey(now, policy.timezone);
        const dailyState = dailyStates.find(
          (item) =>
            item.target === policy.target && item.localDate === localDate,
        );
        const baseDailyMinutes = getDailyLimitMinutes(policy, localDate);
        const allowedSeconds =
          baseDailyMinutes * 60 +
          (dailyState?.extraGrantedMinutes ?? 0) * 60;
        const usedSeconds = dailyState?.activeUsedSeconds ?? 0;

        return {
          ...policy,
          baseDailyMinutes,
          dailyMinutesByWeekday: normalizeDailyMinutesByWeekday(policy),
          localDate,
          activeUsedSeconds: usedSeconds,
          extraGrantedMinutes: dailyState?.extraGrantedMinutes ?? 0,
          remainingSeconds: Math.max(0, allowedSeconds - usedSeconds),
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    return {
      pointTypes: activePointTypes.map((pointType) => ({
        ...pointType,
        balance: balances.get(pointType._id) ?? 0,
        earningsLast30Days: last30DayKeys.map((dateKey) => ({
          dateKey,
          total: earningsByPointTypeAndDay.get(`${pointType._id}:${dateKey}`) ?? 0,
        })),
      })),
      questGroups: activePointTypes.map((pointType) => ({
        pointType: {
          ...pointType,
          balance: balances.get(pointType._id) ?? 0,
        },
        quests: activeQuests
          .filter((quest) => quest.pointTypeId === pointType._id)
          .map((quest) => ({
            ...quest,
            hasPendingRequest: pendingRequestsByQuestId.has(quest._id),
            pendingRequestId: pendingRequestsByQuestId.get(quest._id)?._id ?? null,
          })),
      })),
      ticketGroups: activePointTypes.map((pointType) => ({
        pointType: {
          ...pointType,
          balance: balances.get(pointType._id) ?? 0,
        },
        tickets: activeTickets.filter((ticket) => ticket.pointTypeId === pointType._id),
      })),
      recentHistory: [...history]
        .sort((a, b) => b.occurredAt - a.occurredAt)
        .slice(0, 12)
        .map((entry) => ({
          ...entry,
          tintColor:
            entry.sourceType === "quest"
              ? (questTintById.get(entry.sourceId) ?? null)
              : (ticketTintById.get(entry.sourceId) ?? null),
        })),
      screenTime,
    };
  },
});

export const parent = query({
  args: {},
  handler: async (ctx) => {
    const [
      pointTypes,
      quests,
      tickets,
      requests,
      history,
      policies,
      dailyStates,
      grants,
    ] = await Promise.all([
      ctx.db.query("pointTypes").collect(),
      ctx.db.query("quests").collect(),
      ctx.db.query("tickets").collect(),
      ctx.db.query("questRequests").collect(),
      ctx.db.query("pointEventHistory").collect(),
      ctx.db.query("screenTimePolicies").collect(),
      ctx.db.query("screenTimeDailyState").collect(),
      ctx.db.query("screenTimeExtensionGrants").collect(),
    ]);

    const balances = buildBalanceMap(history);
    const questTintById = new Map(quests.map((quest) => [String(quest._id), quest.tintColor] as const));
    const ticketTintById = new Map(
      tickets.map((ticket) => [String(ticket._id), ticket.tintColor] as const),
    );
    const activePointTypes = sortByOrder(pointTypes.filter((item) => item.isActive));
    const activeQuests = sortByOrder(quests.filter((item) => item.isActive));
    const activeGenericTickets = sortByOrder(
      tickets.filter((item) => item.isActive && item.ticketKind === "generic"),
    );
    const activeExtensionTickets = sortByOrder(
      tickets.filter(
        (item) =>
          item.isActive &&
          item.ticketKind === "screen_time_extension" &&
          item.screenTarget,
      ),
    );
    const extensionTicketByTarget = new Map(
      activeExtensionTickets
        .filter((ticket): ticket is typeof activeExtensionTickets[number] & { screenTarget: ScreenTarget } =>
          ticket.screenTarget !== undefined,
        )
        .map((ticket) => [ticket.screenTarget, ticket] as const),
    );
    const now = Date.now();
    const last30DayKeys = getRecentLocalDateKeys(now, DEFAULT_TIMEZONE, 30);
    const last30DayKeySet = new Set(last30DayKeys);
    const earningsByPointTypeAndDay = new Map<string, number>();

    for (const event of history) {
      if (event.deltaPoints <= 0) {
        continue;
      }

      const dateKey = getLocalDateKey(event.occurredAt, DEFAULT_TIMEZONE);
      if (!last30DayKeySet.has(dateKey)) {
        continue;
      }

      const bucketKey = `${event.pointTypeId}:${dateKey}`;
      earningsByPointTypeAndDay.set(
        bucketKey,
        (earningsByPointTypeAndDay.get(bucketKey) ?? 0) + event.deltaPoints,
      );
    }

    const screenTimePolicies = await Promise.all(
      policies.map(async (policy) => {
        const localDate = getLocalDateKey(now, policy.timezone);
        const dailyState = dailyStates.find(
          (item) =>
            item.target === policy.target && item.localDate === localDate,
        );
        const todayGrants = grants
          .filter(
            (grant) =>
              grant.target === policy.target && grant.localDate === localDate,
          )
          .reduce((total, grant) => total + grant.grantedMinutes, 0);
        const baseDailyMinutes = getDailyLimitMinutes(policy, localDate);

        return {
          ...policy,
          baseDailyMinutes,
          dailyMinutesByWeekday: normalizeDailyMinutesByWeekday(policy),
          localDate,
          activeUsedSeconds: dailyState?.activeUsedSeconds ?? 0,
          extraGrantedMinutes: dailyState?.extraGrantedMinutes ?? 0,
          grantedTodayMinutes: todayGrants,
          lastUsageReportedAt: await getLastUsageReportedAt(
            ctx,
            policy.target,
            policy.timezone,
            now,
          ),
          extensionTicket: extensionTicketByTarget.get(policy.target) ?? null,
          remainingSeconds: Math.max(
            0,
            baseDailyMinutes * 60 +
              (dailyState?.extraGrantedMinutes ?? 0) * 60 -
              (dailyState?.activeUsedSeconds ?? 0),
          ),
        };
      }),
    );

    return {
      pointTypes: activePointTypes.map((pointType) => ({
        ...pointType,
        balance: balances.get(pointType._id) ?? 0,
        earningsLast30Days: last30DayKeys.map((dateKey) => ({
          dateKey,
          total: earningsByPointTypeAndDay.get(`${pointType._id}:${dateKey}`) ?? 0,
        })),
      })),
      quests: activeQuests,
      tickets: activeGenericTickets,
      requests: [...requests].sort((a, b) => b.requestedAt - a.requestedAt),
      recentHistory: [...history]
        .sort((a, b) => b.occurredAt - a.occurredAt)
        .slice(0, 25)
        .map((entry) => ({
          ...entry,
          tintColor:
            entry.sourceType === "quest"
              ? (questTintById.get(entry.sourceId) ?? null)
              : (ticketTintById.get(entry.sourceId) ?? null),
        })),
      screenTimePolicies,
    };
  },
});
