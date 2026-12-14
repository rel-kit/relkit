/** `@relkit/resend` against a local stub of Resend's API. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineApp, defineEnv, env, envVar } from "relkit/config";
import { EmailProviderError } from "relkit/emails/provider";
import { createEmailBindings } from "relkit/emails/runtime";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { createEmailsConformanceHarness } from "@relkit/testing/emails-conformance";
import { resend, resendCapabilities } from "../src/index.ts";
import { createResendProvider, runtimeIntegration } from "../src/runtime/index.ts";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { startResendStub, type ResendStub } from "./resend-stub.ts";

let stub: ResendStub;
const context = () => ({ signal: new AbortController().signal, entry: "email" });
const provider = (apiKey = "re_test") =>
  createResendProvider({ apiKey, baseUrl: stub.url, fetch: stub.fetch });
const message = {
  from: "Acme <hello@acme.dev>",
  to: ["ada@example.com"],
  cc: [],
  bcc: [],
  subject: "Receipt",
  html: "<p>Hi</p>",
  text: "Hi",
  headers: {},
  tags: { kind: "receipt" },
  attachments: [
    { filename: "a.pdf", bytes: new Uint8Array([0, 255, 37]), contentType: "application/pdf" },
  ],
};

beforeEach(() => {
  stub = startResendStub();
});
afterEach(() => stub.stop());

test("send posts Resend's fields with the key, the user agent and the idempotency key", async () => {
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
  expect(id).toBe("re_1");
  expect(request).toMatchObject({ method: "POST", path: "/emails" });
  expect(request!.headers.get("authorization")).toBe("Bearer re_test");
  expect(request!.headers.get("user-agent")).toBe("relkit-resend");
  expect(request!.headers.get("idempotency-key")).toBe("k-1");
  expect(request!.body).toEqual({
    from: "Acme <hello@acme.dev>",
    to: ["ada@example.com"],
    reply_to: "help@acme.dev",
    subject: "Receipt",
    html: "<p>Hi</p>",
    text: "Hi",
    tags: [{ name: "kind", value: "receipt" }],
    attachments: [{ filename: "a.pdf", content: "AP8l", content_type: "application/pdf" }],
    scheduled_at: "2030-01-01T00:00:00.000Z",
  });
});

test("each declared operation calls its endpoint, and get maps last_event", async () => {
  const adapter = provider();
  const { id } = await adapter.send(
    { ...message, attachments: [], scheduledAt: new Date("2030-01-01T00:00:00Z") },
    context(),
  );
  expect(await adapter.get!(id, context())).toMatchObject({
    id,
    status: "scheduled",
    providerStatus: "scheduled",
  });
  await adapter.update!(id, { scheduledAt: new Date("2030-02-01T00:00:00Z") }, context());
  await adapter.cancel!(id, context());
  expect(await adapter.get!(id, context())).toMatchObject({ status: "canceled" });
  expect(await adapter.sendBatch!([{ ...message, attachments: [] }], context())).toEqual([
    { id: "re_2" },
  ]);
  expect(stub.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
    "POST /emails",
    `GET /emails/${id}`,
    `PATCH /emails/${id}`,
    `POST /emails/${id}/cancel`,
    `GET /emails/${id}`,
    "POST /emails/batch",
  ]);
  stub.answer((request) =>
    request.method === "GET" ? Response.json({ id, last_event: null }) : undefined,
  );
  expect(await adapter.get!(id, context())).toMatchObject({
    status: "unknown",
    providerStatus: "null",
  });
});

test("an answer outside 2xx is EmailProviderError with Resend's status and name", async () => {
  stub.failNext({ status: 422 });
  const error = await provider()
    .send(message, context())
    .catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(EmailProviderError);
  expect(error).toMatchObject({
    status: 422,
    providerCode: "stub_error",
    message: "Refused by the stub",
  });
});

test("two entries authenticate with their own keys", async () => {
  const app = defineApp({
    env: defineEnv({}),
    providers: { email: resend(), news: resend({ apiKey: env.secret("NEWS_RESEND_API_KEY") }) },
  });
  expect(app).toBeDefined();
  // The runtime registration builds each entry's provider from its resolved connection; its
  // requests to api.resend.com reach the stub instead.
  const real = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) =>
    real(String(input).replace("https://api.resend.com", stub.url), init)) as typeof fetch;
  try {
    const create = runtimeIntegration.registrations[0]!.create;
    const entry = (apiKey: string) =>
      create({ connection: { apiKey }, behavior: {} } as never).value;
    await entry("re_receipts").send(message, context());
    await entry("re_news").send(message, context());
  } finally {
    globalThis.fetch = real;
  }
  expect(stub.requests.map((request) => request.headers.get("authorization"))).toEqual([
    "Bearer re_receipts",
    "Bearer re_news",
  ]);
});

providerEntryVariableScenarios("resend", {
  make: () => resend(),
  named: () => resend({ apiKey: envVar.secret("NEWSLETTER_KEY") }),
  field: "apiKey",
  variable: "NEWSLETTER_KEY",
});

test("apiKey takes only a secret binding, so no key is written into the graph", () => {
  expect(() => resend({ apiKey: "re_plain" as never })).toThrow("secret binding");
  expect(resend({ from: "Acme <hello@acme.dev>", timeout: 5000 }).connection).toEqual({
    from: "Acme <hello@acme.dev>",
    timeout: 5000,
  });
});

test("the conformance suite passes", async () => {
  const report = await runConformance(
    createEmailsConformanceHarness({
      create: () => provider(),
      capabilities: resendCapabilities,
      delivered: async (id) => stub.delivered(id),
      fail: (failure) => stub.failNext(failure),
    }),
  );
  assertConformance(report);
  expect(report.results.every((result) => result.outcome === "pass")).toBe(true);
});

test("from is the default sender of the entry's emails", () => {
  const { bindings } = createEmailBindings({
    graph: {
      nodes: [
        {
          kind: "provider",
          capability: "email",
          profile: "email",
          adapter: resend({ from: "Acme <hello@acme.dev>" }),
        },
        { kind: "email", id: "orders.receipt" },
      ],
    },
    templates: { "orders.receipt": async () => ({ default: () => null }) },
    resolveProvider: () => provider(),
    useOutbox: false,
  });
  expect(bindings["orders.receipt"]).toMatchObject({
    entry: "email",
    adapter: "resend",
    adapterFrom: "Acme <hello@acme.dev>",
  });
});
