import { expect, test } from "vitest";
import { s as z } from "../../src/schema/index.js";
import { createApp } from "../../src/runtime-hono/index.js";
import { mapRequest, type MappingRequest } from "../../src/runtime-hono/request-mapping.js";
import type { RegistrationPlan } from "../../src/graph/index.js";
import { runtimeCohort } from "./test-cohort.ts";

const source = { file: "src/app.ts", line: 1, column: 1 } as const;

function request(
  value: Request,
  query: MappingRequest["query"] = {},
  headers: MappingRequest["headers"] = {},
): MappingRequest {
  return { request: value, params: { id: "order-1" }, query, headers };
}

test("maps every request source with nesting, defaults, and a named transform", async () => {
  const result = await mapRequest(
    request(
      new Request("http://localhost/orders/order-1", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sku: "sku-1", quantity: 2 }),
      }),
      { term: "all" },
      { authorization: "secret", cookie: "session=abc" },
    ),
    {
      kind: "input",
      fields: {
        id: { kind: "path", name: "id" },
        query: {
          kind: "nested",
          fields: {
            term: { kind: "query", name: "term" },
            limit: { kind: "default", value: { kind: "query", name: "limit" }, default: 20 },
          },
        },
        auth: { kind: "header", name: "authorization" },
        session: { kind: "cookie", name: "session" },
        body: { kind: "body", name: "sku" },
        quantity: { kind: "body", name: "quantity" },
        normalized: {
          kind: "transform",
          transformId: "trim",
          value: { kind: "query", name: "term" },
        },
      },
    },
    { transforms: { trim: z.string().transform((value) => value.trim()) } },
  );

  expect(result).toEqual({
    ok: true,
    value: {
      id: "order-1",
      query: { term: "all", limit: 20 },
      auth: "secret",
      session: "abc",
      body: "sku-1",
      quantity: 2,
      normalized: "all",
    },
  });
});

test("leaves the source request readable after body mapping", async () => {
  const source = new Request("http://localhost/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ orderId: "order-1" }),
  });
  const result = await mapRequest(request(source), {
    kind: "input",
    fields: { orderId: { kind: "body", name: "orderId" } },
  });

  expect(result).toEqual({ ok: true, value: { orderId: "order-1" } });
  expect(source.bodyUsed).toBe(false);
  await expect(source.json()).resolves.toEqual({ orderId: "order-1" });
});

test("rejects missing and duplicate scalar sources with structured issues", async () => {
  const result = await mapRequest(
    request(
      new Request("http://localhost/orders"),
      { tag: ["a", "b"] },
      { "x-token": ["a", "b"], cookie: "id=1; id=2" },
    ),
    {
      kind: "input",
      fields: {
        required: { kind: "query", name: "required" },
        tag: { kind: "query", name: "tag" },
        token: { kind: "header", name: "x-token" },
        id: { kind: "cookie", name: "id" },
      },
    },
  );

  expect(result.ok).toBe(false);
  if (!result.ok)
    expect(result.issues.map(({ code, path }) => [code, path])).toEqual([
      ["missing", ["required"]],
      ["duplicate", ["tag"]],
      ["duplicate", ["token"]],
      ["duplicate", ["id"]],
    ]);
});

test.each([
  ["POST", "null", null],
  ["POST", "an array", []],
  ["POST", "a string", "x"],
  ["PATCH", "null", null],
  ["PATCH", "an array", []],
  ["PATCH", "a string", "x"],
] as const)(
  "rejects a %s JSON body that is %s when fields are mapped",
  async (method, _name, body) => {
    const field = { kind: "body", name: "plate" };
    const result = await mapRequest(
      request(
        new Request("http://localhost/vehicles/v1", {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      ),
      {
        kind: "input",
        fields: {
          id: { kind: "path", name: "id" },
          plate: method === "PATCH" ? { kind: "optional", value: field } : field,
        },
      },
    );

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.issues.map(({ code, path }) => [code, path])).toEqual([
        ["body-not-object", []],
      ]);
  },
);

test("rejects wrong content type, malformed JSON, and oversized bodies", async () => {
  const mapping = { kind: "input", fields: { body: { kind: "whole-body" } } };
  const wrongType = await mapRequest(
    request(
      new Request("http://localhost", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "{}",
      }),
    ),
    mapping,
  );
  const malformed = await mapRequest(
    request(
      new Request("http://localhost", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      }),
    ),
    mapping,
  );
  const tooLarge = await mapRequest(
    request(
      new Request("http://localhost", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "12345",
      }),
    ),
    mapping,
    { maxBodyBytes: 3 },
  );

  expect(wrongType).toMatchObject({ ok: false, issues: [{ code: "content-type" }] });
  expect(malformed).toMatchObject({ ok: false, issues: [{ code: "malformed-json" }] });
  expect(tooLarge).toMatchObject({ ok: false, issues: [{ code: "body-too-large" }] });
});

test("maps multipart fields and stops before engine invocation on failure", async () => {
  const form = new FormData();
  form.append("file", "contents");
  form.append("files", new File(["first"], "first.txt", { type: "text/plain" }));
  form.append("files", new File(["second"], "second.txt", { type: "text/plain" }));
  const multipart = await mapRequest(
    request(new Request("http://localhost", { method: "POST", body: form })),
    {
      kind: "input",
      fields: {
        file: { kind: "multipart", name: "file" },
        files: { kind: "multipart-all", name: "files" },
      },
    },
  );
  expect(multipart).toMatchObject({ ok: true, value: { file: "contents" } });
  if (multipart.ok) {
    expect((multipart.value as any).files.map((file: File) => file.name)).toEqual([
      "first.txt",
      "second.txt",
    ]);
  }

  let calls = 0;
  const plan = routePlan();
  const app = createApp({
    plan,
    manifest: {
      ...runtimeCohort(plan.graphHash),
      functions: {},
      middleware: {},
      requestTransforms: {},
    },
    engine: {
      invoke: async () => {
        calls += 1;
        return { ok: true };
      },
    },
  });
  const response = await app.request("http://localhost/orders");
  expect(response.status).toBe(422);
  expect(calls).toBe(0);
  expect(await response.json()).toMatchObject({
    type: "/errors/validation",
    status: 422,
    code: "validation",
    issues: [{ code: "missing" }],
  });
});

test("applies a route body limit before invoking its target", async () => {
  let calls = 0;
  const trigger = routePlan().httpTriggers[0]!;
  const plan = {
    ...routePlan(),
    httpTriggers: [
      {
        ...trigger,
        config: {
          ...trigger.config,
          method: "POST",
          maxBodyBytes: 3,
          request: { kind: "input", fields: { body: { kind: "whole-body" } } },
        },
      },
    ],
  };
  const app = createApp({
    plan,
    manifest: {
      ...runtimeCohort(plan.graphHash),
      functions: {},
      middleware: {},
      requestTransforms: {},
    },
    engine: { invoke: async () => (calls++, { ok: true }) },
  });
  const response = await app.request("http://localhost/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "12345",
  });

  // D6: an oversize body is 413 everywhere, with the server limit's code and wording.
  expect(response.status).toBe(413);
  expect(calls).toBe(0);
  const body = await response.json();
  expect(body).toMatchObject({
    type: "/errors/payload-too-large",
    status: 413,
    code: "payload-too-large",
    detail: "The request body exceeds the 3-byte limit.",
    requestId: response.headers.get("x-request-id"),
  });
  expect(body).not.toHaveProperty("issues");
});

function routePlan(): RegistrationPlan {
  return {
    graphHash: "sha256:mapping",
    functions: [],
    httpTriggers: [
      {
        kind: "trigger",
        id: "orders.route",
        source,
        triggerType: "http",
        targetFunctionId: "orders.create",
        config: {
          method: "GET",
          path: "/orders",
          request: { kind: "input", fields: { id: { kind: "query", name: "id" } } },
          responses: [{ kind: "validation-error", id: "validation.422", status: 422 }],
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
    middlewares: [],
  };
}

test("reports an unreadable JSON body once for the body instead of once per field", async () => {
  const result = await mapRequest(
    request(
      new Request("http://localhost/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not json",
      }),
    ),
    {
      kind: "input",
      fields: {
        sku: { kind: "body", name: "sku" },
        quantity: { kind: "body", name: "quantity" },
        note: { kind: "body", name: "note" },
      },
    },
  );

  expect(result).toEqual({
    ok: false,
    issues: [{ code: "malformed-json", message: "Request body is not valid JSON", path: [] }],
  });
});
