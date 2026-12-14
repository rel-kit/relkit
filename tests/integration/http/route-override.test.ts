/**
 * `http.override` end to end over HTTP: the compiler infers every input field as for a route without
 * `request` and puts the override's fields in their place, the registration plan carries the merged
 * input mapping, and a real request reaches the function with each field from its source.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { invokeFunction, type InvocationTarget } from "relkit/engine";
import { defineFunction } from "relkit/functions";
import { createRegistrationPlan } from "relkit/graph";
import { defineRoute, http } from "relkit/routes";
import { createApp, type RuntimeManifest } from "relkit/runtime-hono";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../../packages/cli/src/compiler/index.ts";
import { runtimeCohort } from "../runtime-cohort.ts";

const placeInput = s.object({
  orderId: s.string(),
  idempotencyKey: s.string(),
  tenant: s.string(),
  note: s.string(),
  quantity: s.number(),
});
const placeOrder = defineFunction({
  id: "orders.place-order",
  input: placeInput,
  output: s.object({ received: placeInput }),
  handler: async (input) => ({ received: input }),
});
const getInput = s.object({ orderId: s.string(), region: s.string(), page: s.number() });
const getOrder = defineFunction({
  id: "orders.get-order",
  input: getInput,
  output: s.object({ received: getInput }),
  handler: async (input) => ({ received: input }),
});
const write = defineRoute({
  target: placeOrder,
  request: http.override({
    idempotencyKey: http.header("idempotency-key"),
    tenant: http.header("x-tenant"),
  }),
});
const read = defineRoute({
  target: getOrder,
  request: http.override({ region: http.header("x-region") }),
});
const located = (value: object, id: string, method: string) => ({
  ...value,
  id,
  ref: { kind: "route", id },
  method,
  path: "/orders/:orderId",
});
const writeRoute = located(write, "route.post.orders.by-order-id", "POST");
const readRoute = located(read, "route.get.orders.by-order-id", "GET");
const targets: Record<string, typeof placeOrder | typeof getOrder> = {
  "orders.place-order": placeOrder,
  "orders.get-order": getOrder,
};

let server: ReturnType<typeof Bun.serve> | undefined;
let requests: Record<string, unknown> = {};

beforeAll(() => {
  const result = normalizeCompilation({
    descriptors: [placeOrder, getOrder, writeRoute, readRoute],
    projectRoot: "/workspace/app",
  });
  expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  const plan = createRegistrationPlan(result.graph);
  requests = Object.fromEntries(
    plan.httpTriggers.map((trigger) => [trigger.id, trigger.config.request]),
  );
  const manifest: RuntimeManifest = {
    ...runtimeCohort(plan.graphHash),
    functions: targets,
    targets,
    middleware: {},
    routes: { [writeRoute.id]: write, [readRoute.id]: read },
    requestTransforms: {},
  };
  const app = createApp({
    plan,
    manifest,
    engine: {
      invoke: async (invocation) =>
        invokeFunction(
          targets[invocation.functionId] as unknown as InvocationTarget,
          invocation.input,
          { source: "http" },
        ),
    },
  });
  server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => app.fetch(request) });
});

afterAll(async () => {
  await server?.stop(true);
});

test("the plan carries one input mapping: the override's fields, the others inferred", () => {
  expect(requests["route.post.orders.by-order-id"]).toEqual({
    kind: "input",
    fields: {
      orderId: { kind: "path", name: "orderId" },
      idempotencyKey: { kind: "header", name: "idempotency-key" },
      tenant: { kind: "header", name: "x-tenant" },
      note: { kind: "body", name: "note" },
      quantity: { kind: "body", name: "quantity" },
    },
  });
});

test("a write route takes two fields from headers and the rest from the path and the body", async () => {
  const response = await fetch(`http://127.0.0.1:${server!.port}/orders/o-7`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": "k-1",
      "x-tenant": "acme",
    },
    body: JSON.stringify({ note: "gift", quantity: 2 }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    received: { orderId: "o-7", idempotencyKey: "k-1", tenant: "acme", note: "gift", quantity: 2 },
  });
});

test("a read route takes its override from a header and decodes the inferred query", async () => {
  const response = await fetch(`http://127.0.0.1:${server!.port}/orders/o-7?page=3`, {
    headers: { "x-region": "eu" },
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    received: { orderId: "o-7", region: "eu", page: 3 },
  });
});
