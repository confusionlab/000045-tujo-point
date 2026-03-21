import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export async function rejectPendingQuestRequests(
  ctx: MutationCtx,
  questId: Id<"quests">,
) {
  const resolvedAt = Date.now();

  for await (const request of ctx.db
    .query("questRequests")
    .withIndex("by_quest_status", (q) =>
      q.eq("questId", questId).eq("status", "pending"),
    )) {
    await ctx.db.patch(request._id, {
      status: "rejected",
      resolvedAt,
    });
  }
}
