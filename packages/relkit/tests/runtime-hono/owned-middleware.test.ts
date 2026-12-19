/**
 * Middleware a service owns runs only where a middleware file mounts it by name (design D16, Labs):
 * the mount runs the owned middleware's handler at its path, `http.from` reads the data that
 * middleware provides through the mount, owned middleware reads its service export's `props`, and
 * owned middleware no file mounts never runs.
 */
import { expect, test } from "vitest";
import { Hono } from "hono";
import { defineFunction } from "../../src/app/index.js";
import { invokeFunction, type InvocationTarget } from "../../src/engine/index.js";
import type { RegistrationPlan } from "../../src/graph/index.js";
import { defineMiddleware, http } from "../../src/routes/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/identity-bind.js";
import { s } from "../../src/schema/index.js";
import { defineService, exportService } from "../../src/services/index.js";
import { materializeRoutes, type RuntimeManifest } from "../../src/runtime-hono/materialize-routes";
import { runtimeCohort } from "./test-cohort.ts";

const source = {
  file: "src/routes/middleware/analytics.middleware.ts",
  line: 1,
  column: 1,
} as const;
const ran: string[] = [];
// `posthog.track`, owned by `posthog` and mounted by `analytics`.
const track = defineMiddleware({
  provides: s.object({ tenantId: s.string() }),
  handler: async (context, next, relkit) => {
    ran.push(`track:${(relkit as { readonly props?: { readonly key: string } }).props?.key}`);
    await relkit.provide({ tenantId: context.req.header("x-tenant") ?? "none" });
    await next();
  },
});
// `posthog.audit`, owned by `posthog` and mounted by no file.
const audit = defineMiddleware({
  handler: async (_context, next) => {
    ran.push("audit");
    await next();
  },
});
// The export of `posthog` gives its owned middleware `props`, here from its `dev` values.
const posthog = defineService({ middleware: ["posthog.track", "posthog.audit"] });
exportService(posthog, { props: s.object({ key: s.string().default("phc") }), dev: { props: {} } });
bindDescriptorIdentity(posthog, "posthog");
const analytics = defineMiddleware("/orders/*", "posthog.track");
const getTenant = defineFunction({
  id: "posthog.get-tenant",
  input: s.object({ tenantId: s.string() }),
  output: s.object({ tenantId: s.string() }),
  handler: async (input) => input,
});

function app() {
  const app = new Hono();
  materializeRoutes(app, {
    plan: {
      graphHash: "sha256:owned-middleware",
      functions: [],
      httpTriggers: [
        {
          kind: "trigger",
          id: "route.get.orders",
          source,
          triggerType: "http",
          targetFunctionId: "posthog.get-tenant",
          config: {
            method: "GET",
            path: "/orders/:orderId",
            // Typed through the mount from the registry (tests/types/registry-names); this package
            // has no registry, so the test names the owned middleware, as the runtime reads no object.
            request: http.input({ tenantId: http.from(track, "tenantId") }),
            responses: [{ kind: "success", id: "ok", status: 200 }],
            middleware: [],
            transforms: [],
          },
        },
      ],
      queues: [],
      schedules: [],
      eventTriggers: [],
      buckets: [],
      caches: [],
      tools: [],
      agents: [],
      channels: [],
      middlewares: [
        {
          kind: "middleware",
          id: "analytics",
          source,
          path: "/orders/*",
          order: 0,
          target: "posthog.track",
        },
        { kind: "middleware", id: "posthog.audit", source, path: "", order: 1 },
        { kind: "middleware", id: "posthog.track", source, path: "", order: 2 },
      ],
    } as unknown as RegistrationPlan,
    manifest: {
      ...runtimeCohort("sha256:owned-middleware"),
      functions: {},
      middleware: { analytics, "posthog.audit": audit, "posthog.track": track },
      requestTransforms: {},
      routes: {},
    } satisfies RuntimeManifest,
    engine: {
      invoke: async (options) =>
        invokeFunction(getTenant as unknown as InvocationTarget, options.input, { source: "http" }),
    },
  });
  return app;
}

test("a mounted owned middleware runs at the mount's path and provides data to the route", async () => {
  ran.length = 0;
  const response = await app().request("/orders/o-1", { headers: { "x-tenant": "acme" } });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ tenantId: "acme" });
  expect(ran).toEqual(["track:phc"]);
});

test("owned middleware no file mounts never runs", async () => {
  ran.length = 0;
  await app().request("/orders/o-1");
  await app().request("/anything");
  expect(ran).toEqual(["track:phc"]);
});

test("the mount and the owned forms are frozen descriptors", () => {
  expect(analytics).toMatchObject({
    kind: "middleware",
    path: "/orders/*",
    target: "posthog.track",
  });
  expect(Object.isFrozen(analytics)).toBe(true);
  expect("path" in track).toBe(false);
  expect(() => defineMiddleware("*", "track" as never)).toThrow("posthog.track");
  expect(() => defineMiddleware({ handler: "no" } as never)).toThrow("handler must be a function");
});
