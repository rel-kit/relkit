/** `@relkit/usesend` against a local stub of useSend's API, hosted and self-hosted. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineApp, defineEnv, env, envVar } from "relkit/config";
import { EmailProviderError } from "relkit/emails/provider";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { createEmailsConformanceHarness } from "@relkit/testing/emails-conformance";
import { usesend, usesendCapabilities } from "../src/index.ts";
import { createUsesendProvider, runtimeIntegration } from "../src/runtime/index.ts";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { startUsesendStub, type UsesendStub } from "./usesend-stub.ts";

let stub: UsesendStub;
const context = () => ({ signal: new AbortController().signal, entry: "email" });
const provider = (apiKey = "us_test") =>
  createUsesendProvider({ apiKey, url: stub.url, fetch: stub.fetch });
const message = {
  from: "Acme <hello@acme.dev>",
  to: ["ada@example.com"],
  cc: ["cc@example.com"],
  bcc: [],
  subject: "Receipt",
  html: "<p>Hi</p>",
  text: "Hi",
  headers: { "X-Order": "1" },
  tags: { kind: "receipt" },
  attachments: [
    { filename: "a.pdf", bytes: new Uint8Array([0, 255, 37]), contentType: "application/pdf" },
  ],
};

beforeEach(() => {
  stub = startUsesendStub();
});
afterEach(() => stub.stop());

test("send posts useSend's fields under /api/v1 and drops tags", async () => {
  const { id } = await provider().send(
    {
      ...message,
      replyTo: "help@acme.dev",
      idempotencyKey: "k-1",
      scheduledAt: new Date("2030-01-01T00:00:00Z"),
    },
    context(),
  );
  const [request] = stub.requests;
  expect(id).toBe("us_1");
  expect(request).toMatchObject({ method: "POST", path: "/api/v1/emails" });
  expect(request!.headers.get("authorization")).toBe("Bearer us_test");
  expect(request!.headers.get("idempotency-key")).toBe("k-1");
  expect(request!.body).toEqual({
    from: "Acme <hello@acme.dev>",
    to: ["ada@example.com"],
    cc: ["cc@example.com"],
    replyTo: "help@acme.dev",
    subject: "Receipt",
    html: "<p>Hi</p>",
    text: "Hi",
    headers: { "X-Order": "1" },
    attachments: [{ filename: "a.pdf", content: "AP8l" }],
    scheduledAt: "2030-01-01T00:00:00.000Z",
  });
});

test("the hosted service is app.usesend.com, and url names a self-hosted instance", async () => {
  const seen: string[] = [];
  const recording = ((input: string | URL | Request) => {
    seen.push(String(input));
    return Promise.resolve(Response.json({ emailId: "us_1" }));
  }) as typeof fetch;
  await createUsesendProvider({ apiKey: "k", fetch: recording }).send(message, context());
  await createUsesendProvider({
    apiKey: "k",
    url: "https://mail.acme.dev/",
    fetch: recording,
  }).send(message, context());
  expect(seen).toEqual([
    "https://app.usesend.com/api/v1/emails",
    "https://mail.acme.dev/api/v1/emails",
  ]);
  expect(usesend().connection).toEqual({});
  expect(usesend({ url: new URL("https://mail.acme.dev") }).connection).toEqual({
    url: "https://mail.acme.dev/",
  });
});

test("each declared operation calls its endpoint, and get reads the latest event", async () => {
  const adapter = provider();
  const { id } = await adapter.send(
    { ...message, scheduledAt: new Date("2030-01-01T00:00:00Z") },
    context(),
  );
  expect(await adapter.get!(id, context())).toMatchObject({
    id,
    status: "scheduled",
    providerStatus: "SCHEDULED",
  });
  await adapter.update!(id, { scheduledAt: new Date("2030-02-01T00:00:00Z") }, context());
  await adapter.cancel!(id, context());
  expect(await adapter.get!(id, context())).toMatchObject({
    status: "canceled",
    providerStatus: "CANCELLED",
  });
  expect(await adapter.sendBatch!([message], context())).toEqual([{ id: "us_2" }]);
  expect(stub.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
    "POST /api/v1/emails",
    `GET /api/v1/emails/${id}`,
    `PATCH /api/v1/emails/${id}`,
    `POST /api/v1/emails/${id}/cancel`,
    `GET /api/v1/emails/${id}`,
    "POST /api/v1/emails/batch",
  ]);
});

test("cancel of an email that is no longer scheduled is EmailProviderError 400", async () => {
  const adapter = provider();
  const { id } = await adapter.send(message, context());
  const error = await adapter.cancel!(id, context()).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(EmailProviderError);
  expect(error).toMatchObject({ status: 400, providerCode: "BAD_REQUEST" });
});

test("two entries authenticate with their own keys", async () => {
  expect(
    defineApp({
      env: defineEnv({}),
      providers: {
        email: usesend(),
        news: usesend({ apiKey: env.secret("NEWS_USESEND_API_KEY") }),
      },
    }),
  ).toBeDefined();
  const create = runtimeIntegration.registrations[0]!.create;
  const entry = (apiKey: string) =>
    create({ connection: { apiKey, url: stub.url }, behavior: {} } as never).value;
  await entry("us_receipts").send(message, context());
  await entry("us_news").send(message, context());
  expect(stub.requests.map((request) => request.headers.get("authorization"))).toEqual([
    "Bearer us_receipts",
    "Bearer us_news",
  ]);
});

providerEntryVariableScenarios("usesend", {
  make: () => usesend(),
  named: () => usesend({ apiKey: envVar.secret("NEWSLETTER_KEY") }),
  field: "apiKey",
  variable: "NEWSLETTER_KEY",
});

test("the conformance suite passes", async () => {
  const report = await runConformance(
    createEmailsConformanceHarness({
      create: () => provider(),
      capabilities: usesendCapabilities,
      delivered: async (id) => stub.delivered(id),
      fail: (failure) => stub.failNext(failure),
      drops: ["tags", "contentType"],
    }),
  );
  assertConformance(report);
  expect(report.results.every((result) => result.outcome === "pass")).toBe(true);
});
