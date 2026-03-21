/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as bootstrap from "../bootstrap.js";
import type * as constants from "../constants.js";
import type * as dashboard from "../dashboard.js";
import type * as http from "../http.js";
import type * as lib_date from "../lib/date.js";
import type * as lib_deleteHelpers from "../lib/deleteHelpers.js";
import type * as lib_format from "../lib/format.js";
import type * as lib_screenTimeServer from "../lib/screenTimeServer.js";
import type * as lib_state from "../lib/state.js";
import type * as lib_tintColors from "../lib/tintColors.js";
import type * as migrations from "../migrations.js";
import type * as pointTypes from "../pointTypes.js";
import type * as quests from "../quests.js";
import type * as requests from "../requests.js";
import type * as screenTime from "../screenTime.js";
import type * as tickets from "../tickets.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  bootstrap: typeof bootstrap;
  constants: typeof constants;
  dashboard: typeof dashboard;
  http: typeof http;
  "lib/date": typeof lib_date;
  "lib/deleteHelpers": typeof lib_deleteHelpers;
  "lib/format": typeof lib_format;
  "lib/screenTimeServer": typeof lib_screenTimeServer;
  "lib/state": typeof lib_state;
  "lib/tintColors": typeof lib_tintColors;
  migrations: typeof migrations;
  pointTypes: typeof pointTypes;
  quests: typeof quests;
  requests: typeof requests;
  screenTime: typeof screenTime;
  tickets: typeof tickets;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
