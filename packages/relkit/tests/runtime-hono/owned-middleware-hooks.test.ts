/**
 * Owned middleware calls its service's hooks over HTTP (design D7, D16, Labs): the middleware declares
 * the hook in `dependencies`, and the request reaches the replacement the application gives, or else
 * the export's `dev` implementation.
 */
import { Hono } from "hono";
import { expect, test } from "vitest";
import { createRuntimeHandle, runWithRelkit } from "../../src/engine/runtime-handle.js";
import type { RegistrationPlan } from "../../src/graph/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/identity-bind.js";
import { defineMiddleware, defineRoute } from "../../src/routes/index.js";
import { materializeRoutes, type RuntimeManifest } from "../../src/runtime-hono/materialize-routes";
import { s } from "../../src/schema/index.js";
import { defineService, exportService } from "../../src/services/index.js";
import { runtimeCohort } from "./test-cohort.ts";

const source = { file: "src/routes/middleware/audit.middleware.ts", line: 1, column: 1 } as const;

// `stripe.audit`, owned by `stripe`, labels each request through the hook `stripe.label`.
const audit = defineMiddleware({
  dependencies: { hooks: ["stripe.label" as never] },
  handler: async (context, next, relkit) => {
    const { hooks } = relkit as unknown as {
      readonly hooks: { readonly stripe: { readonly label: (input: unknown) => Promise<string> } };
    };
    await next();
    context.header("x-label", await hooks.stripe.label({ path: context.req.path }));
  },
});
const label = exportService.hook({
  description: "Labels a request.",
  input: s.object({ path: s.string() }),
  output: s.string(),
});
const stripe = defineService({ middleware: ["stripe.audit"] });
exportService(stripe, {
  hooks: { label },
  dev: { hooks: { label: async ({ path }: { readonly path: string }) => `dev:${path}` } },
});
bindDescriptorIdentity(stripe, "stripe");
const mounted = defineMiddleware("*", "stripe.audit");
const ping = defineRoute({ id: "ping", handler: () => new Response("pong") });

/** The application, with the hook sources its configuration would give. */
function application(sources: Readonly<Record<string, Readonly<Record<string, unknown>>>>) {
  const handle = createRuntimeHandle({ services: {}, invoke: async () => ({}), sources });
  const app = new Hono();
  materializeRoutes(app, {
    plan: {
      graphHash: "sha256:owned-hooks",
      functions: [],
      httpTriggers: [
        {
          kind: "trigger",
          triggerType: "http",
          id: "ping",
          targetFunctionId: "ping",
          source,
          config: { method: "GET", path: "/ping", rawHandler: true, request: null, responses: [] },
        },
      ],
      ...{ queues: [], schedules: [], eventTriggers: [], buckets: [], caches: [] },
      ...{ tools: [], agents: [], channels: [] },
      middlewares: [
        { kind: "middleware", id: "audit", source, path: "*", order: 0, target: "stripe.audit" },
        { kind: "middleware", id: "stripe.audit", source, path: "", order: 1 },
      ],
    } as unknown as RegistrationPlan,
    manifest: {
      ...runtimeCohort("sha256:owned-hooks"),
      functions: {},
      middleware: { audit: mounted, "stripe.audit": audit },
      requestTransforms: {},
      routes: { ping },
    } satisfies RuntimeManifest,
    engine: { invoke: async () => ({}) },
  });
  return (path: string) => runWithRelkit(handle, () => app.request(path));
}

test("mounted owned middleware calls the export's dev hook", async () => {
  const response = await application({})("/ping");
  expect(await response.text()).toBe("pong");
  expect(response.headers.get("x-label")).toBe("dev:/ping");
});

test("the application's hook replaces the dev implementation", async () => {
  const replacement = async ({ path }: { readonly path: string }) => `app:${path}`;
  const response = await application({ hooks: { "stripe.label": replacement } })("/ping");
  expect(response.headers.get("x-label")).toBe("app:/ping");
});
