import { withExportProps } from "../services/export-runtime.js";
import { publicTrace } from "../invocation/index.js";
import { declaredClients } from "../engine/handle-clients.js";
import type { MiddlewareDescriptor, MiddlewareServices } from "../routes/index.js";
import { createPublicClockEffect } from "../runtime-effect/index.js";
import type { Context, Hono, Next } from "hono";
import { runHttp } from "./http-effect.js";
import { getEntry, isRecord } from "./materialize-routes-utils.js";
import type { RouteMaterializationOptions } from "./materialize-routes.js";
import { getRequestState } from "./middleware.js";
import { withProvide } from "./middleware-data.js";
import { middlewareOwner, setRequestOwner } from "./request-owner.js";
import { failureOutcome, recordDetail } from "./request-record-utils.js";
import { thrownError } from "./thrown-failure.js";

/** Registers declared middleware deterministically before materialized routes.
 * @param app - Hono application receiving the configured endpoints or middleware.
 * @param options - Application dependencies and configuration for this domain.
 * @returns Nothing; registers callable manifest middleware in stable declaration-ID order. A mount
 * runs the handler of the owned middleware it names, under that middleware's ID.
 */
export function registerRouteMiddleware(app: Hono, options: RouteMaterializationOptions): void {
  for (const middleware of [...options.plan.middlewares].sort((a, b) => a.id.localeCompare(b.id))) {
    // Middleware a service owns has no path and runs only where a mount names it (design D16).
    if (middleware.path === "") continue;
    const runs = middleware.target ?? middleware.id;
    const descriptor = getEntry(options.manifest.middleware, runs);
    if (!isMiddleware(descriptor)) continue;
    app.use(
      middleware.path,
      createMiddlewareHandler(runs, descriptor, options, middleware.target !== undefined),
    );
  }
}

/** Executes declared middleware with trace attribution and request-record outcomes.
 * @param middlewareId - Stable registered middleware identifier used for attribution.
 * @param descriptor - Resolved runtime declaration and its application callbacks.
 * @param options - Application dependencies and configuration for this domain.
 * @param owned - Whether a service owns the middleware, so an export's `props` reach it.
 * @returns A native handler preserving the declared middleware result and recording its outcome.
 */
function createMiddlewareHandler(
  middlewareId: string,
  descriptor: MiddlewareDescriptor,
  options: RouteMaterializationOptions,
  owned = false,
): (context: Context, next: Next) => Promise<Response | void> {
  return async (context, next) => {
    const state = getRequestState(context);
    const startedAt = Date.now();
    try {
      const result = await publicTrace.span(`relkit.middleware.${middlewareId}`, async () =>
        descriptor.handler(
          context,
          // A middleware that read the body, as a webhook's signature check does, leaves it for the route.
          async () => {
            await restoreReadBody(context);
            return next();
          },
          withOwnerProps(
            owned,
            middlewareId,
            withClients(
              middlewareId,
              descriptor,
              withProvide(
                await middlewareContext(middlewareId, context.req.raw, state, options),
                descriptor,
                context.req.raw,
              ),
            ),
          ),
        ),
      );
      recordDetail(state?.requestRecord, {
        kind: "middleware",
        targetId: middlewareId,
        durationMs: Math.max(0, Date.now() - startedAt),
        outcome: "success",
      });
      return result;
    } catch (cause) {
      const failure = failureOutcome(cause, state?.signal);
      recordDetail(state?.requestRecord, {
        kind: "middleware",
        targetId: middlewareId,
        durationMs: Math.max(0, Date.now() - startedAt),
        outcome: failure.outcome,
      });
      setRequestOwner(context, middlewareOwner(middlewareId, options.plan));
      throw thrownError(cause);
    }
  };
}

/** Body cache entries that hold the request's own bytes. */
const BYTES: ReadonlySet<string> = new Set(["arrayBuffer", "text", "blob"]);

/**
 * Gives the route back a body a middleware read through `context.req`, which Hono keeps in its body
 * cache. The bytes are the request's own, except for a form read only with `formData()`, which is
 * sent again as multipart. A body read from `context.req.raw` directly is gone, since nothing kept it.
 * @param context - The request's Hono context.
 * @returns Resolves once `context.req.raw` can be read again.
 */
async function restoreReadBody(context: Context): Promise<void> {
  const { req } = context;
  const cached = Object.keys(req.bodyCache);
  if (!req.raw.bodyUsed || cached.length === 0) return;
  const formOnly = cached.includes("formData") && !cached.some((key) => BYTES.has(key));
  if (!formOnly) {
    req.raw = new Request(req.raw, { body: await req.arrayBuffer() });
    return;
  }
  // Only the parsed form is kept: send it again as multipart, under a header with its new boundary.
  const headers = new Headers(req.raw.headers);
  headers.delete("content-type");
  headers.delete("content-length");
  req.raw = new Request(req.raw, { body: await req.formData(), headers });
}

/** Builds trusted middleware dependencies and an interruptible clock bridge.
 * @param middlewareId - Stable registered middleware identifier used for attribution.
 * @param request - Native request whose headers, body and cancellation signal define this operation.
 * @param state - State owned by the current request or operation.
 * @param options - Application dependencies and configuration for this domain.
 * @returns The configured middleware context, or defaults with public tracing and an interruptible clock.
 */
async function middlewareContext(
  middlewareId: string,
  request: Request,
  state: ReturnType<typeof getRequestState>,
  options: RouteMaterializationOptions,
): Promise<MiddlewareServices> {
  const signal = state?.signal ?? new AbortController().signal;
  if (options.middlewareContext !== undefined) {
    return options.middlewareContext({
      middlewareId,
      signal,
      request,
      ...(options.auth === undefined ? {} : { auth: options.auth.contextFor(request) }),
      ...(state?.requestId === undefined ? {} : { requestId: state.requestId }),
      ...(state?.traceId === undefined ? {} : { traceId: state.traceId }),
    });
  }
  /** Discard middleware log calls when no application context supplied a logger.
   * @returns Nothing; the default context has no logging sink.
   */
  const noop = (): void => undefined;
  return {
    signal,
    env: Object.freeze({}),
    auth:
      options.auth?.contextFor(request) ??
      Object.freeze({ getSession: () => Promise.resolve(null) }),
    log: Object.freeze({ trace: noop, debug: noop, info: noop, warn: noop, error: noop }),
    trace: publicTrace,
    time: await runHttp(
      createPublicClockEffect(
        { run: (effect, settings) => runHttp(effect, settings?.signal) },
        signal,
      ),
    ),
  };
}

/** Adds the clients a middleware declares to its third argument (design D9).
 * @param middlewareId - Stored ID of the middleware.
 * @param descriptor - The middleware, whose `dependencies` name the clients.
 * @param relkit - The argument without clients.
 * @returns The argument, with the declared clients when the middleware declares any.
 */
function withClients<Relkit extends object>(
  middlewareId: string,
  descriptor: MiddlewareDescriptor,
  relkit: Relkit,
): Relkit {
  if (descriptor.dependencies === undefined) return relkit;
  return { ...declaredClients(middlewareId, descriptor.dependencies), ...relkit };
}

/** Gives owned middleware the `props` of its service's export, on a copy of its third argument. */
function withOwnerProps<Relkit extends object>(
  owned: boolean,
  middlewareId: string,
  relkit: Relkit,
): Relkit {
  return owned ? withExportProps({ ...relkit }, middlewareId) : relkit;
}

/** Recognizes a callable middleware descriptor before route registration.
 * @param value - Value inspected, validated or projected by this operation.
 * @returns Whether the inspected value satisfies the declared type guard.
 */
function isMiddleware(value: unknown): value is MiddlewareDescriptor {
  return isRecord(value) && typeof value.handler === "function";
}
