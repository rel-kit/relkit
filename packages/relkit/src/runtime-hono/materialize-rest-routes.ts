/**
 * Registers checked REST declarations without importing RPC/MCP transports.
 * Auth, route middleware, HEAD precedence and rate limits are shared by eager
 * and prepared applications. Raw handlers retain their native Fetch boundary;
 * their result is checked before returning it to Hono.
 */
import type { HttpTriggerRegistration } from "../graph/index.js";
import type { Context, Hono } from "hono";
import { declaredClients } from "../engine/handle-clients.js";
import { registerRouteAuth } from "./auth.js";
import { installClientRoutesEndpoint } from "./client-routes.js";
import { mountBetterAuth } from "./better-auth-mount.js";
import { installHttpLogging } from "./http-logging.js";
import {
  announceRoute,
  createRouteHandler,
  getEntry,
  isRecord,
} from "./materialize-routes-utils.js";
import { assertHttpManifest } from "./materialize-routes-validation.js";
import type { RouteMaterializationOptions } from "./materialize-routes.types.js";
import { withRateLimit } from "./rate-limit.js";
import { withClientIdentity } from "./route-identity.js";
import { routeOwner, setRequestOwner } from "./request-owner.js";
import { registerRouteMiddleware } from "./route-middleware.js";
import { thrownError } from "./thrown-failure.js";

/** Registers declared routes after validating the entire manifest.
 * @param app - Shell with framework policy already installed.
 * @param options - Validated cohort and invocation dependencies.
 * @returns Nothing; registration has no asynchronous resource lifetime.
 */
export function materializeRestRoutes(app: Hono, options: RouteMaterializationOptions): void {
  assertHttpManifest(options);
  installHttpLogging(app, options);
  installClientRoutesEndpoint(app, options);
  registerRouteAuth(app, options.plan.httpTriggers, options.auth);
  registerRouteMiddleware(app, options);
  const triggers = [...options.plan.httpTriggers].sort(
    (left, right) => Number(right.config.method === "HEAD") - Number(left.config.method === "HEAD"),
  );
  for (const trigger of triggers) {
    if (trigger.config.rawHandler === true) {
      registerRawRoute(app, trigger, options);
      continue;
    }
    const owner = routeOwner(trigger, options.plan);
    const guarded = withRateLimit(
      trigger,
      options,
      withClientIdentity(trigger, options, createRouteHandler(trigger, options)),
    );
    const handler = (context: Context) => {
      setRequestOwner(context, owner);

      return guarded(context);
    };
    for (const path of trigger.config.runtimePaths ?? [trigger.config.path]) {
      if (trigger.config.method === "HEAD") {
        app.on("GET", path, (context, next) =>
          context.req.method === "HEAD" ? handler(context) : next(),
        );
      } else {
        app.on(trigger.config.method, path, handler);
      }
    }
  }
  mountBetterAuth(app, options);
}

/** Installs a callable raw declaration without trusting its output shape.
 * @param app - Shell receiving native Fetch routes.
 * @param trigger - Checked raw route declaration.
 * @param options - Complete manifest from the same cohort.
 * @returns Nothing; an invalid native response rejects at request execution.
 */
function registerRawRoute(
  app: Hono,
  trigger: HttpTriggerRegistration,
  options: RouteMaterializationOptions,
): void {
  const route = getEntry(options.manifest.routes ?? {}, trigger.id);
  if (!isRecord(route) || typeof route.handler !== "function") return;
  const handler = route.handler;
  const dependencies = isRecord(route.dependencies) ? route.dependencies : undefined;
  /** Calls the guarded native function and validates its Fetch result; a route that declares
   * `dependencies` also receives their clients, from the running application (design D9).
   * @param context - Request supplied by Hono.
   * @returns The native response; incompatible output throws at this boundary.
   */
  const owner = routeOwner(trigger, options.plan);
  const run = async (context: Context): Promise<Response> => {
    setRequestOwner(context, owner);
    announceRoute(context, trigger);
    const clients =
      dependencies === undefined
        ? []
        : [
            declaredClients(
              trigger.id,
              dependencies as Readonly<Record<string, readonly string[]>>,
            ),
          ];
    let response: unknown;
    try {
      response = await handler(context.req.raw, ...clients);
    } catch (cause) {
      throw thrownError(cause);
    }
    if (!(response instanceof Response))
      throw new TypeError("Raw HTTP handler must return a Response.");
    return response;
  };
  for (const path of trigger.config.runtimePaths ?? [trigger.config.path]) {
    if (trigger.config.method === "ALL") app.all(path, run);
    else app.on(trigger.config.method, path, run);
  }
}
