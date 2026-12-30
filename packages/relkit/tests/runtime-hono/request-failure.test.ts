/**
 * Every branch that ends a request in a 500 writes one error record: development names the code,
 * the place and the refused fields, production only the code and the ID, and neither shows a value
 * the request carried. The response body stays the same.
 */
import { expect, test } from "vitest";
import { z } from "zod";
import type { RegistrationPlan } from "../../src/graph/index.js";
import { InvocationValidationError, validateDeclaredError } from "../../src/invocation/index.js";
import { keepValidated } from "../../src/invocation/validated-value.js";
import { createObservabilityCollector } from "../../src/observability/index.js";
import { applicationFailure, unexpectedDefect } from "../../src/runtime-effect/index.js";
import { createApp, type RuntimeManifest } from "../../src/runtime-hono/index.js";
import { runtimeCohort } from "./test-cohort.ts";

const SECRET = "ada@example.com";
const order = z.object({ id: z.string(), customer: z.object({ age: z.number() }) });
const refused = { id: "o-1", customer: { age: SECRET } };

/** One way for a request to fail. */
interface Failing {
  /** What the function does. */
  readonly invoke?: () => Promise<unknown>;
  /** Fields of the authored route. */
  readonly route?: Readonly<Record<string, unknown>>;
  readonly config?: Readonly<Record<string, unknown>>;
  readonly middleware?: () => unknown;
  /** The runtime of the application. */
  readonly runtime?: Partial<Parameters<typeof createApp>[0]>;
  /** Response schemas, by response ID. */
  readonly schemas?: Readonly<Record<string, unknown>>;
}

const raised = (id: string, data: unknown) =>
  applicationFailure({ id, message: "The order is gone.", data });

const outputError = () => {
  const { error } = order.safeParse(refused);
  const issues = error?.issues ?? [];

  return keepValidated(new InvocationValidationError("output", issues), {
    schema: order,
    value: refused,
    issues,
  });
};

/** What a client rejects with when the function it calls returned a refused value. */
const failedCall = () => {
  const { error } = order.safeParse(refused);
  const issues = error?.issues ?? [];

  return unexpectedDefect(
    keepValidated(new InvocationValidationError("output", issues), {
      schema: order,
      value: refused,
      issues,
      functionId: "stock.count",
    }),
  );
};

const response = { id: "success", status: 200, kind: "success" };
const notFound = { id: "orders.notFound", status: 404, kind: "error" };
const definitions = [{ id: "orders.notFound", data: order }];

const cases: Readonly<Record<string, readonly [Failing, string, readonly string[]]>> = {
  "a value the response schema refuses": [
    { invoke: async () => refused, config: { responses: [response] }, schemas: { success: order } },
    "RELKIT_RESPONSE_INVALID",
    ["customer.age: expected number, received string", "function orders.getOrder"],
  ],
  "a value the output schema refuses": [
    { invoke: async () => Promise.reject(outputError()) },
    "RELKIT_OUTPUT_VALIDATION",
    ["customer.age: expected number, received string"],
  ],
  "a refused output the engine made a defect": [
    { invoke: async () => Promise.reject(unexpectedDefect(outputError())) },
    "RELKIT_OUTPUT_VALIDATION",
    ["customer.age: expected number, received string"],
  ],
  "a value that is not JSON": [
    { invoke: async () => circular() },
    "RELKIT_RESPONSE_INVALID",
    ["function orders.getOrder (src/orders/get-order.function.ts)"],
  ],
  "an error the function does not declare": [
    {
      invoke: async () =>
        Promise.reject(await validateDeclaredError(definitions, raised("orders.gone", {}))),
    },
    "RELKIT_ERROR_UNDECLARED",
    ['"orders.gone", an error it does not declare'],
  ],
  "an error with data its declaration refuses": [
    {
      invoke: async () =>
        Promise.reject(
          await validateDeclaredError(definitions, raised("orders.notFound", refused)),
        ),
    },
    "RELKIT_ERROR_UNDECLARED",
    ["customer.age: expected number, received string"],
  ],
  "an error the route has no response for": [
    { invoke: async () => Promise.reject(raised("orders.gone", {})) },
    "RELKIT_ERROR_UNDECLARED",
    ['route "orders.get" has no response for'],
  ],
  "an error the route's response refuses": [
    {
      invoke: async () => Promise.reject(raised("orders.notFound", refused)),
      config: { responses: [notFound] },
      schemas: { "orders.notFound": order },
    },
    "RELKIT_RESPONSE_INVALID",
    ["customer.age: expected number, received string"],
  ],
  "a response option that throws": [
    {
      invoke: async () => ({ id: "o-1" }),
      route: {
        response: () => {
          throw new Error("no such status");
        },
      },
    },
    "RELKIT_UNEXPECTED_DEFECT",
    ["Error: no such status", "at tests/runtime-hono/request-failure.test.ts:"],
  ],
  "a middleware that throws": [
    {
      middleware: () => {
        throw new Error("no tenant");
      },
    },
    "RELKIT_UNEXPECTED_DEFECT",
    ["Error: no tenant", "middleware tenants.require (src/tenants/require.middleware.ts)"],
  ],
  "a route handler that throws": [
    {
      route: {
        handler: () => {
          throw new Error("no upload");
        },
      },
      config: { rawHandler: true },
    },
    "RELKIT_UNEXPECTED_DEFECT",
    ["Error: no upload", "route orders.get (src/routes/orders.ts)"],
  ],
  "a function that another one called": [
    { invoke: async () => Promise.reject(failedCall()) },
    "RELKIT_OUTPUT_VALIDATION",
    ["function stock.count (src/stock/count.function.ts)", "customer.age: expected number"],
  ],
  "a function that a route handler called": [
    { route: { handler: async () => Promise.reject(failedCall()) }, config: { rawHandler: true } },
    "RELKIT_OUTPUT_VALIDATION",
    ["function stock.count (src/stock/count.function.ts)", "customer.age: expected number"],
  ],
  "a function that a middleware called": [
    { middleware: async () => Promise.reject(unexpectedDefect(new Error("no stock"))) },
    "RELKIT_UNEXPECTED_DEFECT",
    ["Error: no stock", "middleware tenants.require"],
  ],
  "a rate limit whose store fails, before the function runs": [
    {
      config: {
        rateLimit: {
          limit: 1,
          windowMs: 1_000,
          storeId: "limits",
          key: { kind: "constant", value: "all" },
        },
      },
      runtime: {
        rateLimitRuntime: { resolveStore: () => Promise.reject(new Error("no store")) },
      },
    },
    "RELKIT_UNEXPECTED_DEFECT",
    ["Error: no store", "function orders.getOrder"],
  ],
  "a route handler that throws a string": [
    {
      route: {
        handler: () => {
          throw "no upload";
        },
      },
      config: { rawHandler: true },
    },
    "RELKIT_UNEXPECTED_DEFECT",
    ["Error: no upload"],
  ],
};

test.each(Object.entries(cases))(
  "development says why the request failed: %s",
  async (_name, [failing, code, lines]) => {
    const { status, body, logs } = await run("development", failing);

    expect(status).toBe(500);
    expect(body).toMatchObject({
      code: "internal-error",
      detail: "The request failed unexpectedly.",
      requestId: "request.failed",
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      requestId: "request.failed",
      fields: { "relkit.error.code": code },
    });
    for (const line of lines) {
      expect(logs[0]?.message).toContain(line);
    }
    expect(JSON.stringify(logs)).not.toContain(SECRET);
    expect(JSON.stringify(body)).not.toContain(SECRET);
  },
);

test.each(Object.entries(cases).filter(([, [, code]]) => code !== "RELKIT_RESPONSE_INVALID"))(
  "production names only the code and the ID: %s",
  async (_name, [failing, code]) => {
    const { status, logs } = await run("production", failing);

    expect(status).toBe(500);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.message).toMatch(new RegExp(`^Request failed: \\w+ \\(${code}\\)\\.$`, "u"));
    expect(logs[0]?.fields["exception.message"]).toBeUndefined();
    expect(logs[0]?.fields["exception.stacktrace"]).toBeUndefined();
    expect(JSON.stringify(logs)).not.toContain("src/");
  },
);

test("a request that succeeds or fails as declared writes no failure", async () => {
  const good = await run("development", { invoke: async () => ({ id: "o-1" }) });
  const declared = await run("development", {
    invoke: async () => Promise.reject(raised("orders.notFound", {})),
    config: { responses: [{ id: "orders.notFound", status: 404, kind: "error" }] },
  });

  expect([good.status, declared.status]).toEqual([200, 404]);
  expect([...good.logs, ...declared.logs]).toEqual([]);
});

test("a request that took too long is recorded, and one whose client left is not", async () => {
  const waits = (signal: AbortSignal) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("no answer")));
    });
  const failing = (context: { get: (key: string) => AbortSignal }) => waits(context.get("signal"));
  const middleware = failing as unknown as () => unknown;
  const late = await run("development", {
    middleware,
    runtime: { middleware: { requestId: () => "request.failed", timeoutMs: 20 } },
  });
  const left = await run("development", { middleware }, AbortSignal.timeout(20));

  expect([late.logs.length, left.logs.length]).toEqual([1, 0]);
});

function circular(): unknown {
  const value: Record<string, unknown> = {};
  value.self = value;

  return value;
}

async function run(mode: "development" | "production", failing: Failing, signal?: AbortSignal) {
  const collector = createObservabilityCollector();
  const app = createApp({
    plan: plan(failing),
    manifest: manifest(failing),
    observability: collector,
    responseMapping: {
      mode,
      projectRoot: process.cwd().replace(/\/packages\/relkit$/u, "") + "/packages/relkit",
    },
    middleware: { requestId: () => "request.failed" },
    engine: { invoke: failing.invoke ?? (async () => ({})) },
    ...failing.runtime,
  });
  const answer = await app.request(
    new Request("http://localhost/orders", signal === undefined ? {} : { signal }),
  );
  const body: unknown = await answer.json();
  const logs = collector
    .read()
    .filter(
      (value): value is Extract<typeof value, { signal: "log" }> =>
        value.signal === "log" && value.fields["exception.type"] !== undefined,
    );

  return { status: answer.status, body, logs };
}

function plan({ config, middleware }: Failing): RegistrationPlan {
  const source = (file: string) => ({ file, line: 1, column: 1 });

  return {
    graphHash: "sha256:request-failure",
    functions: [
      {
        kind: "function",
        id: "orders.getOrder",
        input: { schema: {} },
        output: { schema: {} },
        errors: [],
        source: source("src/orders/get-order.function.ts"),
      },
      { kind: "function", id: "stock.count", source: source("src/stock/count.function.ts") },
    ],
    middlewares:
      middleware === undefined
        ? []
        : [
            {
              id: "tenants.require",
              path: "/orders",
              source: source("src/tenants/require.middleware.ts"),
            },
          ],
    httpTriggers: [
      {
        kind: "trigger",
        id: "orders.get",
        source: source("src/routes/orders.ts"),
        triggerType: "http",
        targetFunctionId: "orders.getOrder",
        config: {
          method: "GET",
          path: "/orders",
          request: { kind: "input", fields: {} },
          responses: [],
          middleware: [],
          transforms: [],
          ...config,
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
  } as unknown as RegistrationPlan;
}

function manifest({ route, middleware, schemas = {} }: Failing): RuntimeManifest {
  return {
    ...runtimeCohort("sha256:request-failure"),
    functions: { "orders.getOrder": { handler: () => ({}) } },
    routes: route === undefined ? {} : { "orders.get": route },
    middleware:
      middleware === undefined
        ? {}
        : { "tenants.require": { path: "/orders", handler: middleware } },
    requestTransforms: {},
    responseSchemas: schemas,
  };
}
