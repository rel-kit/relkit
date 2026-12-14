/**
 * Middleware and raw routes that declare `dependencies` (design D9): a middleware calls a function and
 * a raw route triggers a job through clients bound to the running application, calling as `system`.
 * Two applications in one process each reach only their own. Runs on Node and on Bun.
 */
import { Hono } from "hono";
import { describe, expect, test } from "vitest";
import { createRuntimeHandle, runWithRelkit } from "../../src/engine/runtime-handle.js";
import type { RegistrationPlan } from "../../src/graph/index.js";
import { defineMiddleware, defineRoute } from "../../src/routes/index.js";
import { materializeRoutes, type RuntimeManifest } from "../../src/runtime-hono/materialize-routes";
import { runtimeCohort } from "./test-cohort.ts";

const source = { file: "src/routes/orders/route.ts", line: 1, column: 1 } as const;

// The test project declares other names in `Relkit.Names`, so these lists are cast and the clients read untyped.
type Clients = Readonly<Record<string, Record<string, Record<string, any>>>>;
const orderAuth = defineMiddleware("/orders/*", {
  dependencies: { functions: ["orders.authorizeOrder" as never] },
  handler: async (context, next, relkit) => {
    const { functions } = relkit as unknown as Clients;
    const result = await functions!.orders!.authorizeOrder!({
      authorization: context.req.header("authorization") ?? "",
    });
    if (result.allowed !== true) return context.json({ error: "unauthorized" }, 401);
    await next();
    context.header("x-app", String(result.app));
  },
});
const exportRoute = defineRoute({
  id: "orders.export",
  dependencies: { jobs: ["orders.exportOrders" as never] },
  handler: async (request, relkit) => {
    const { jobs } = relkit as unknown as Clients;
    const run = await jobs!.orders!.exportOrders!.trigger({ since: new URL(request.url).search });
    return Response.json(run, { status: 202 });
  },
});
const plain = defineRoute({
  id: "orders.plain",
  handler: (request) => new Response(request.method),
});

/** One raw route trigger of the plan. */
function rawTrigger(id: string, method: string, path: string) {
  const config = { method, path, rawHandler: true, request: null, responses: [] };
  return { kind: "trigger", triggerType: "http", id, targetFunctionId: id, source, config };
}

/** One application: its routes, and a handle whose function calls and job triggers it records. */
function application(name: string) {
  const calls: { functionId: string; input: unknown; principal: unknown }[] = [];
  const triggered: unknown[] = [];
  const handle = createRuntimeHandle({
    services: {},
    invoke: async (functionId, input, call) => {
      calls.push({ functionId, input, principal: call?.principal });
      return { allowed: (input as { authorization: string }).authorization === "ok", app: name };
    },
    sources: {
      jobs: {
        "orders.exportOrders": {
          trigger: async (input: unknown) => (triggered.push(input), { runId: `${name}-run` }),
        },
      },
    },
  });
  const app = new Hono();
  materializeRoutes(app, {
    plan: {
      graphHash: `sha256:${name}`,
      functions: [],
      httpTriggers: [
        rawTrigger("orders.export", "POST", "/orders/export"),
        rawTrigger("orders.plain", "GET", "/plain"),
      ],
      ...{ queues: [], schedules: [], eventTriggers: [], buckets: [], caches: [] },
      ...{ tools: [], agents: [], channels: [] },
      middlewares: [{ kind: "middleware", id: "order-auth", source, path: "/orders/*", order: 0 }],
    } as unknown as RegistrationPlan,
    manifest: {
      ...runtimeCohort(`sha256:${name}`),
      functions: {},
      middleware: { "order-auth": orderAuth },
      requestTransforms: {},
      routes: { "orders.export": exportRoute, "orders.plain": plain },
    } satisfies RuntimeManifest,
    engine: { invoke: async () => ({}) },
  });
  const request = (path: string, init?: RequestInit) =>
    runWithRelkit(handle, () => app.request(path, init));
  return { request, calls, triggered };
}

const exportRequest = (authorization: string) => ({
  method: "POST",
  headers: { authorization },
});

describe("declared clients of middleware and raw routes", () => {
  test("a middleware calls a function as system", async () => {
    const { request, calls } = application("first");
    expect((await request("/orders/export?since=1", exportRequest("no"))).status).toBe(401);
    expect(calls).toEqual([
      { functionId: "orders.authorizeOrder", input: { authorization: "no" }, principal: undefined },
    ]);
  });

  test("a raw route triggers a job through the provider's job source", async () => {
    const { request, triggered } = application("first");
    const response = await request("/orders/export?since=1", exportRequest("ok"));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ runId: "first-run" });
    expect(triggered).toEqual([{ since: "?since=1" }]);
  });

  test("a raw route without dependencies receives the request alone", async () => {
    const { request } = application("first");
    expect(await (await request("/plain")).text()).toBe("GET");
  });

  test("two applications in one process each reach their own", async () => {
    const first = application("first");
    const second = application("second");
    const responses = await Promise.all([
      first.request("/orders/export", exportRequest("ok")),
      second.request("/orders/export", exportRequest("ok")),
      first.request("/orders/export", exportRequest("ok")),
    ]);
    expect(responses.map((response) => response.headers.get("x-app"))).toEqual([
      "first",
      "second",
      "first",
    ]);
    expect(await Promise.all(responses.map((response) => response.json()))).toEqual([
      { runId: "first-run" },
      { runId: "second-run" },
      { runId: "first-run" },
    ]);
    expect([first.calls.length, first.triggered.length]).toEqual([2, 2]);
    expect([second.calls.length, second.triggered.length]).toEqual([1, 1]);
  });

  test("outside a running application the request fails", async () => {
    const app = new Hono();
    materializeRoutes(app, {
      plan: {
        graphHash: "sha256:none",
        functions: [],
        httpTriggers: [rawTrigger("orders.export", "POST", "/orders/export")],
        ...{ queues: [], schedules: [], eventTriggers: [], buckets: [], caches: [] },
        ...{ tools: [], agents: [], channels: [], middlewares: [] },
      } as unknown as RegistrationPlan,
      manifest: {
        ...runtimeCohort("sha256:none"),
        functions: {},
        middleware: {},
        requestTransforms: {},
        routes: { "orders.export": exportRoute },
      } satisfies RuntimeManifest,
      engine: { invoke: async () => ({}) },
    });
    expect((await app.request("/orders/export", { method: "POST" })).status).toBe(500);
  });
});
