import { api } from "./_generated/api";
import type { MutationCtx } from "./_generated/server";
import { mutation } from "./_generated/server";
import { pickRandomTintColor } from "./lib/tintColors";

const BATCH_SIZE = 128;

export const backfillTintColors = mutation({
  args: {},
  handler: async (ctx) => {
    const patchedQuests = await backfillQuestTintColors(ctx, BATCH_SIZE);
    const patchedTickets =
      patchedQuests < BATCH_SIZE
        ? await backfillTicketTintColors(ctx, BATCH_SIZE - patchedQuests)
        : 0;

    const hasMore = await hasMissingTintColors(ctx);

    if (hasMore) {
      await ctx.scheduler.runAfter(0, api.migrations.backfillTintColors, {});
    }

    return {
      hasMore,
      patchedQuests,
      patchedTickets,
    };
  },
});

async function backfillQuestTintColors(ctx: MutationCtx, limit: number) {
  let patched = 0;

  for await (const quest of ctx.db.query("quests")) {
    if (quest.tintColor !== undefined) {
      continue;
    }

    await ctx.db.patch(quest._id, {
      tintColor: pickRandomTintColor(),
    });
    patched += 1;

    if (patched >= limit) {
      break;
    }
  }

  return patched;
}

async function backfillTicketTintColors(ctx: MutationCtx, limit: number) {
  let patched = 0;

  for await (const ticket of ctx.db.query("tickets")) {
    if (ticket.tintColor !== undefined) {
      continue;
    }

    await ctx.db.patch(ticket._id, {
      tintColor: pickRandomTintColor(),
    });
    patched += 1;

    if (patched >= limit) {
      break;
    }
  }

  return patched;
}

async function hasMissingTintColors(ctx: MutationCtx) {
  for await (const quest of ctx.db.query("quests")) {
    if (quest.tintColor === undefined) {
      return true;
    }
  }

  for await (const ticket of ctx.db.query("tickets")) {
    if (ticket.tintColor === undefined) {
      return true;
    }
  }

  return false;
}
