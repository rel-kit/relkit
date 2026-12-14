/**
 * A `defineRoutes` entry whose target is a function's name (design D8), end to end over HTTP: the
 * compiler gives the route its function, the registration plan carries the inferred path input, the
 * runtime binds the name, and a real request reaches the function.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { invokeFunction, type InvocationTarget } from "relkit/engine";
import { defineFunction } from "relkit/functions";
import { createRegistrationPlan } from "relkit/graph";
import { bindDescriptorIdentity } from "relkit/invocation";
import { defineRoutes } from "relkit/routes";
import { createApp, type RuntimeManifest } from "relkit/runtime-hono";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../../packages/cli/src/compiler/index.ts";
import { runtimeCohort } from "../runtime-cohort.ts";

const getOrder = defineFunction({
  id: "orders.get-order",
  input: s.object({ orderId: s.string() }),
  output: s.object({ orderId: s.string(), total: s.number() }),
  handler: async ({ orderId }) => ({ orderId, total: 42 }),
});
const orders = {
  kind: "service",
  id: "orders",
  ref: { kind: "service", id: "orders" },
  functions: ["orders.getOrder"],
};
const { GET } = defineRoutes({ GET: "orders.getOrder" });
const routeId = "route.get.orders.by-order-id";
// Discovery gives the route its stored ID, method and path from the file.
const route = {
  ...GET,
  id: routeId,
  ref: { kind: "route", id: routeId },
  method: "GET",
  path: "/orders/:orderId",
};

let server: ReturnType<typeof Bun.serve> | undefined;
let calls: string[] = [];

beforeAll(() => {
  const result = normalizeCompilation({
    descriptors: [getOrder, orders, route],
    projectRoot: "/workspace/app",
  });
  const errors = result.diagnostics.filter((diagnostic) => diagnostic.severity === "error");
  expect(errors).toEqual([]);
  // The manifest binds every descriptor's stored ID, which gives the named target its function.
  bindDescriptorIdentity(getOrder, "orders.get-order");
  expect((GET as unknown as { target: unknown }).target).toBe(getOrder);
  const plan = createRegistrationPlan(result.graph);
  const manifest: RuntimeManifest = {
    ...runtimeCohort(plan.graphHash),
    functions: { "orders.get-order": getOrder },
    middleware: {},
    routes: { [routeId]: GET },
    requestTransforms: {},
  };
  const app = createApp({
    plan,
    manifest,
    engine: {
      invoke: async (invocation) => {
        calls.push(invocation.functionId);
        return invokeFunction(getOrder as unknown as InvocationTarget, invocation.input, {
          source: "http",
        });
      },
    },
  });
  server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => app.fetch(request) });
});

afterAll(async () => {
  await server?.stop(true);
});

test("a request reaches the function the route names", async () => {
  calls = [];
  const response = await fetch(`http://127.0.0.1:${server!.port}/orders/o-7`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ orderId: "o-7", total: 42 });
  expect(calls).toEqual(["orders.get-order"]);
});
