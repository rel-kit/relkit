/**
 * A route middleware that reads the request bytes, as a webhook's signature check does, leaves the
 * body for the route: the route still maps its input from the same JSON body.
 */
import { expect, test } from "vitest";
import { Hono } from "hono";
import { defineFunction } from "../../src/app/index.js";
import { invokeFunction, type InvocationTarget } from "../../src/engine/index.js";
import type { RegistrationPlan } from "../../src/graph/index.js";
import { defineMiddleware } from "../../src/routes/index.js";
import { s } from "../../src/schema/index.js";
import { materializeRoutes, type RuntimeManifest } from "../../src/runtime-hono/materialize-routes";
import { runtimeCohort } from "./test-cohort.ts";

const source = { file: "src/routes/hooks/route.ts", line: 1, column: 1 } as const;
let read = 0;
const verify = defineMiddleware("/hooks", async (context, next) => {
  read = (await context.req.arrayBuffer()).byteLength;
  await next();
});
const receive = defineFunction({
  id: "hooks.receive",
  input: s.object({ id: s.string() }),
  output: s.object({ id: s.string() }),
  handler: async (input) => input,
});

/** A Hono app with one POST route behind a body-reading middleware, `verify` and JSON unless given. */
function app(middleware = verify, from: "body" | "multipart" = "body") {
  const app = new Hono();
  materializeRoutes(app, {
    plan: {
      graphHash: "sha256:middleware-body",
      functions: [],
      httpTriggers: [
        {
          kind: "trigger",
          id: "route.post.hooks",
          source,
          triggerType: "http",
          targetFunctionId: "hooks.receive",
          config: {
            method: "POST",
            path: "/hooks",
            request: { kind: "input", fields: { id: { kind: from, name: "id" } } },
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
      middlewares: [{ kind: "middleware", id: "verify", source, path: "/hooks", order: 0 }],
    } as unknown as RegistrationPlan,
    manifest: {
      ...runtimeCohort("sha256:middleware-body"),
      functions: {},
      middleware: { verify: middleware },
      requestTransforms: {},
      routes: {},
    } satisfies RuntimeManifest,
    engine: {
      invoke: async (options) =>
        invokeFunction(receive as unknown as InvocationTarget, options.input, { source: "http" }),
    },
  });
  return app;
}

test("a route reads the body a middleware has already read", async () => {
  const body = JSON.stringify({ id: "evt_1" });
  const response = await app().request("/hooks", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  expect(read).toBe(body.length);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ id: "evt_1" });
});

test("a route reads a multipart form a middleware has already parsed", async () => {
  let parsed: unknown;
  const formCheck = defineMiddleware("/hooks", async (context, next) => {
    parsed = (await context.req.formData()).get("id");
    await next();
  });
  const form = new FormData();
  form.set("id", "evt_2");
  const response = await app(formCheck, "multipart").request("/hooks", {
    method: "POST",
    body: form,
  });
  expect(parsed).toBe("evt_2");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ id: "evt_2" });
});
