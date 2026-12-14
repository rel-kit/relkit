/**
 * The email side of the Inspector in a generated server (task 8.6 of add-emails-and-pdfs): under
 * `relkit dev` a handler's email and a test whose entry has no variables go to the local outbox, a
 * test whose entry's variables are set goes through the entry (a stub here) and keeps a copy in
 * the outbox, and an application outside `relkit dev` has no outbox and says why.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "../../packages/relkit/node_modules/hono";
import * as inspectorApi from "../../packages/relkit/src/inspector-api/index.ts";
import * as emailRuntime from "../../packages/relkit/src/emails/runtime.ts";
import { missingEntryVariables } from "../../packages/relkit/src/engine/store-environment.ts";
import { loadTemplate, receipt } from "../../packages/relkit/tests/emails/fixtures/clients.ts";
import { defineEnv } from "../../packages/relkit/src/config/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { inspectorEndpointsSource } from "../../packages/cli/src/commands/build-server-http-inspector.ts";
import { SERVER_RUNTIME_SUPPORT_SOURCE } from "../../packages/cli/src/commands/build-server-runtime-support.ts";
import { SERVER_EMAILS_SOURCE } from "../../packages/cli/src/commands/build-server-emails.ts";
import { resend } from "../../integrations/packages/resend/src/index.ts";

const token = "fixture-private-token";
const identity = { generationId: "test", graphHash: "sha256:test" };
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const application = Reflect.apply(defineApp, undefined, [
  { id: "shop", env: defineEnv({}), providers: { email: resend() } },
]);
const { graph } = normalizeCompilation({ descriptors: [application, receipt] });

/** Starts the generated inspector of an application with one email and a Resend entry. */
async function server(options: { readonly environment: string; readonly key?: string }) {
  const cwd = await mkdtemp(join(tmpdir(), "relkit-email-inspector-"));
  cleanups.push(() => rm(cwd, { recursive: true, force: true }));
  const delivered: unknown[] = [];
  const entry = {
    send: async (message: unknown) => {
      delivered.push(message);
      return { id: `re_${delivered.length}` };
    },
  };
  const registry = {
    resolve: (capability: string) => ({
      value: capability === "email" ? entry : {},
      binding: { adapter: { features: [] } },
    }),
  };
  const values = options.key === undefined ? {} : { RESEND_API_KEY: options.key };
  const app = new Hono();
  const scope = {
    app,
    module: inspectorApi,
    ...emailRuntime,
    missingEntryVariables,
    createProviderRegistry: async () => registry,
    providerStartup: Promise.resolve(registry),
    plan: { jobs: [], events: [], buckets: [], caches: [] },
    runtimeManifest: {
      functions: {},
      targets: {},
      services: {},
      emails: { "orders.receipt": receipt },
      templates: { emails: { "orders.receipt": loadTemplate } },
    },
    process: {
      env: { RELKIT_INSPECTOR_SESSION_TOKEN: token, EMAIL_FROM: "shop@example.com" },
      cwd: () => cwd,
    },
    graph,
    application,
    storeValues: values,
    runtimeIntegrationModules: {},
    environment: options.environment,
    writeRuntimeLog: () => undefined,
    telemetry: {
      collect: (value: unknown) => value,
      exportCounters: () => ({}),
      exporterStats: () => [],
    },
  };
  new Function(
    ...Object.keys(scope),
    `
    const InspectorQueryError = module.InspectorQueryError;
    const generationId = "${identity.generationId}", graphHash = "${identity.graphHash}";
    const activationFingerprint = undefined, internalEndpointsEnabled = true;
    const runtimeIntegrationsPlan = {}, telemetryConfiguration = {};
    function pdfSources() { return {}; }
    ${SERVER_RUNTIME_SUPPORT_SOURCE}
    ${SERVER_EMAILS_SOURCE}
    globalThis.__handlerEmails = () => emailSources(undefined);
    ${inspectorEndpointsSource({ maxPreviewBytes: 1_048_576 } as never).replace("installInspectorEndpoints(app,", "module.installInspectorEndpoints(app,")}
  `,
  )(...Object.values(scope));
  return { app, delivered, cwd };
}

async function call(app: Hono, path: string, body?: Record<string, unknown>) {
  const response = await app.request(`/_relkit/v1${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-relkit-inspector-session-token": token },
    ...(body === undefined
      ? {}
      : { body: JSON.stringify({ ...identity, idempotencyKey: crypto.randomUUID(), ...body }) }),
  });
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

test("the entry's variable missing: the test and a handler's email go to the outbox", async () => {
  const { app, delivered } = await server({ environment: "development" });
  const destination = await call(app, "/runtime/emails/orders.receipt/destination");
  expect(destination.body.destination).toEqual({
    destination: "outbox",
    entry: "email",
    missing: ["EMAIL_RESEND_API_KEY or RESEND_API_KEY"],
  });
  // A handler under relkit dev sends to the local outbox.
  const bindings = (globalThis as any).__handlerEmails();
  await emailRuntime
    .createEmailClient(receipt as never, bindings["orders.receipt"])
    .send({ to: "grace@example.com", input: { orderId: "ord_1", total: 1 } });
  const sent = await call(app, "/actions/emails/orders.receipt/send", {
    input: { orderId: "ord_2", total: 1 },
    to: "ada@example.com",
    confirmed: true,
  });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  expect(sent.body.sent).toMatchObject({ destination: "outbox", entry: "email" });
  expect(delivered).toEqual([]);
  const outbox = (await call(app, "/runtime/emails/outbox")).body.outbox;
  expect(outbox.available).toBe(true);
  expect(
    outbox.emails.map((email: any) => [email.subject, email.to[0], email.test ?? false]),
  ).toEqual([
    ["Receipt ord_1", "grace@example.com", false],
    ["Receipt ord_2", "ada@example.com", true],
  ]);
});

test("with the entry's variable set, a confirmed test goes through the entry and is copied", async () => {
  const { app, delivered } = await server({ environment: "development", key: "re_test" });
  const sent = await call(app, "/actions/emails/orders.receipt/send", {
    input: { orderId: "ord_3", total: 1 },
    to: "ada@example.com",
    confirmed: true,
  });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  expect(sent.body.sent).toEqual({ id: "re_1", destination: "entry", entry: "email", missing: [] });
  expect(delivered).toHaveLength(1);
  const outbox = (await call(app, "/runtime/emails/outbox")).body.outbox;
  expect(outbox.emails).toEqual([
    expect.objectContaining({ entry: "email", subject: "Receipt ord_3", test: true }),
  ]);
});

test("a cancelled send is never posted; nothing is sent or stored", async () => {
  const { app, delivered } = await server({ environment: "development", key: "re_test" });
  const refused = await call(app, "/actions/emails/orders.receipt/send", {
    input: { orderId: "ord_4", total: 1 },
    to: "ada@example.com",
  });
  expect(refused.status).toBe(428);
  expect(delivered).toEqual([]);
  expect((await call(app, "/runtime/emails/outbox")).body.outbox.emails).toEqual([]);
});

test("outside relkit dev the application has no outbox and says why", async () => {
  const { app } = await server({ environment: "test", key: "re_test" });
  const outbox = (await call(app, "/runtime/emails/outbox")).body.outbox;
  expect(outbox).toMatchObject({ available: false, emails: [] });
  expect(outbox.reason).toContain("relkit dev");
});
