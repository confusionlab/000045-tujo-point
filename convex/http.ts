import { api, internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { isScreenTarget } from "./constants";
import { httpRouter } from "convex/server";

const http = httpRouter();

function withCors(response: Response) {
  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set("Access-Control-Allow-Headers", "Content-Type");
  response.headers.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  return response;
}

function noContent() {
  return withCors(new Response(null, { status: 204 }));
}

async function ensureSeeded(ctx: any) {
  await ctx.runMutation(api.bootstrap.ensureSeedData, {});
}

http.route({
  path: "/adapter/state",
  method: "OPTIONS",
  handler: httpAction(async () => noContent()),
});

http.route({
  path: "/adapter/state",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    await ensureSeeded(ctx);

    const url = new URL(request.url);
    const target = url.searchParams.get("target");
    if (!isScreenTarget(target)) {
      return withCors(
        Response.json({ error: "invalid_target" }, { status: 400 }),
      );
    }

    const state = await ctx.runQuery(internal.screenTime.getAdapterStateInternal, {
      target,
    });
    return withCors(Response.json(state));
  }),
});

http.route({
  path: "/adapter/report-usage",
  method: "OPTIONS",
  handler: httpAction(async () => noContent()),
});

http.route({
  path: "/adapter/report-usage",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    await ensureSeeded(ctx);
    const body = await request.json();
    if (
      !body ||
      !isScreenTarget(body.target) ||
      typeof body.bucketKey !== "string" ||
      typeof body.seconds !== "number" ||
      (body.bucketStartedAt !== undefined && typeof body.bucketStartedAt !== "number")
    ) {
      return withCors(
        Response.json({ error: "invalid_payload" }, { status: 400 }),
      );
    }

    const state = await ctx.runMutation(internal.screenTime.recordUsageInternal, {
      target: body.target,
      bucketKey: body.bucketKey,
      seconds: body.seconds,
      bucketStartedAt: body.bucketStartedAt,
    });

    return withCors(Response.json(state));
  }),
});

http.route({
  path: "/adapter/purchase-extension",
  method: "OPTIONS",
  handler: httpAction(async () => noContent()),
});

http.route({
  path: "/adapter/purchase-extension",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    await ensureSeeded(ctx);
    const body = await request.json();
    if (!body || !isScreenTarget(body.target)) {
      return withCors(
        Response.json({ error: "invalid_payload" }, { status: 400 }),
      );
    }

    try {
      const state = await ctx.runMutation(
        internal.screenTime.purchaseExtensionInternal,
        {
          target: body.target,
        },
      );

      return withCors(Response.json(state));
    } catch (error) {
      return withCors(
        Response.json(
          {
            error: error instanceof Error ? error.message : "purchase_failed",
          },
          { status: 400 },
        ),
      );
    }
  }),
});

export default http;
