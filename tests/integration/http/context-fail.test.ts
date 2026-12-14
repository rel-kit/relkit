/**
 * `context.fail` through a route (design D11): the response has the error's mapped status, its stored
 * ID as the code and its safe data; data the error's schema refuses is a safe internal error.
 */
import { describe, expect, test } from "bun:test";
import { defineError, defineFunction } from "relkit/functions";
import { invokeFunction, type InvocationTarget } from "relkit/engine";
import type { HttpTriggerRegistration, RegistrationPlan } from "relkit/graph";
import { createApp, type RuntimeManifest } from "relkit/runtime-hono";
import { s } from "relkit/schema";
import { createTestHttpClient } from "../../../packages/testing/src/index.ts";
import { runtimeCohort } from "../runtime-cohort.ts";

const missing = defineError({
  id: "orders.order-missing",
  data: s.object({ orderId: s.string() }),
  message: "Order not found",
  http: { status: 404 },
});

const getOrder = defineFunction({
  id: "orders.get-order",
  input: s.object({ orderId: s.string() }),
  output: s.object({ ok: s.boolean() }),
  errors: ["orders.orderMissing"],
  handler: async ({ orderId }, context) => {
    if (orderId === "bad")
      return context.fail("orders.orderMissing", { orderId: ["leaked-value"] } as never);
    return context.fail("orders.orderMissing", { orderId });
  },
});

function route(): HttpTriggerRegistration {
  return {
    kind: "trigger",
    id: "orders.get-order.route",
    source: { file: "src/routes/orders/route.ts", line: 1, column: 1 },
    triggerType: "http",
    targetFunctionId: getOrder.id,
    config: {
      method: "GET",
      path: "/orders/:orderId",
      request: { kind: "input", fields: { orderId: { kind: "path", name: "orderId" } } },
      responses: [{ kind: "error", id: "missing.404", errorId: missing.id, status: 404 }],
      middleware: [],
      transforms: [],
    },
  } as unknown as HttpTriggerRegistration;
}

function client() {
  const plan = {
    graphHash: "sha256:context-fail",
    functions: [],
    httpTriggers: [route()],
    queues: [],
    schedules: [],
    eventTriggers: [],
    buckets: [],
    caches: [],
    tools: [],
    agents: [],
    middlewares: [],
  } as unknown as RegistrationPlan;
  const manifest: RuntimeManifest = {
    ...runtimeCohort(plan.graphHash),
    functions: {},
    middleware: {},
    routes: {},
    targets: {},
    requestTransforms: {},
  };
  const app = createApp({
    plan,
    manifest,
    engine: {
      invoke: (invocation) =>
        invokeFunction(getOrder as unknown as InvocationTarget, invocation.input, {
          source: "http",
        }),
    },
  });
  return createTestHttpClient(app);
}

describe("context.fail through a route", () => {
  test("responds with the mapped status, the stored ID as the code and the safe data", async () => {
    const http = client();
    try {
      const response = await http.get("/orders/o-1");
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({
        status: 404,
        code: "orders.order-missing",
        data: { orderId: "o-1" },
      });
    } finally {
      await http.close();
    }
  });

  test("answers invalid data with a safe internal error that does not expose it", async () => {
    const http = client();
    try {
      const response = await http.get("/orders/bad");
      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body).toMatchObject({ code: "internal-error" });
      expect(JSON.stringify(body)).not.toContain("leaked-value");
    } finally {
      await http.close();
    }
  });
});
