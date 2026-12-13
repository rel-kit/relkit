/**
 * The email and PDF actions of the bridge: renders in the application process through the
 * application's authority, the dialog's confirmation for a test send, the preview limit, the
 * action history, and the vocabulary that has no other email, PDF or bucket write action.
 */
import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { createLocalEmailOutbox } from "../../../src/providers-local/emails/outbox.ts";
import {
  createInspectorEmailActions,
  installInspectorEndpoints,
  type InspectorActionServices,
} from "../../../src/inspector-api/index.ts";
import { entryBinding, input, loadTemplate, receipt } from "../../emails/fixtures/clients.ts";
import { identity, post } from "./actions-fixtures.ts";

const PDF = new TextEncoder().encode(
  "%PDF-1.7\n1 0 obj << /Type /Pages /Count 2 >> endobj\n2 0 obj << /Type /Page >> endobj\n3 0 obj << /Type /Page >> endobj\n%%EOF",
);

/** An application with one email, its outbox, a recording entry and a PDF authority. */
function application(options: { readonly missing?: readonly string[]; readonly limit?: number }) {
  const outbox = createLocalEmailOutbox();
  const delivered: unknown[] = [];
  const pdfCalls: unknown[] = [];
  const audits: Record<string, unknown>[] = [];
  const entry = entryBinding({
    send: async (message) => {
      delivered.push(message);
      return { id: `re_${delivered.length}` };
    },
  });
  const actions: InspectorActionServices = {
    emails: createInspectorEmailActions({
      emails: { "orders.receipt": receipt },
      bindings: () => ({
        "orders.receipt": {
          ...entry,
          provider: outbox.provider("orders.receipt", "email"),
          outbox: true,
        },
      }),
      entryBindings: () => ({ "orders.receipt": { ...entry, adapterFrom: "shop@example.com" } }),
      outbox: () => outbox,
      missingVariables: () => options.missing ?? [],
    }),
    pdfs: {
      exists: (id) => id === "orders.invoice",
      render: async (request) => {
        pdfCalls.push(request);
        return { bytes: PDF, filename: "invoice-ord_1.pdf" };
      },
    },
    audit: (record) => {
      audits.push(record as unknown as Record<string, unknown>);
    },
  };
  const app = new Hono();
  installInspectorEndpoints(app, {
    getActiveGeneration: () => ({ ...identity, actions }),
    ...(options.limit === undefined ? {} : { maxPreviewBytes: options.limit }),
  });
  return { app, outbox, delivered, pdfCalls, audits };
}

const body = (key: string, extra: Record<string, unknown> = {}) => ({
  ...identity,
  idempotencyKey: key,
  ...extra,
});

describe("email.render", () => {
  test("renders in the application with the subject, the sender, both parts and the size", async () => {
    const { app, audits } = application({});
    const response = await post(
      app,
      "/actions/emails/orders.receipt/render",
      body("r1", { input }),
    );
    expect(response.status).toBe(200);
    const preview = ((await response.json()) as { preview: Record<string, unknown> }).preview;
    expect(preview).toMatchObject({ subject: "Receipt ord_1", from: "shop@example.com" });
    expect(preview.html).toContain("ord_1");
    expect(preview.text).toMatch(/ord_1/i);
    expect(preview.size).toBe(new TextEncoder().encode(preview.html as string).byteLength);
    expect(audits).toContainEqual(
      expect.objectContaining({
        action: "email.render",
        targetId: "orders.receipt",
        outcome: "applied",
      }),
    );
  });

  test("an input that fails the schema fails with the issues on their fields", async () => {
    const { app } = application({});
    const response = await post(
      app,
      "/actions/emails/orders.receipt/render",
      body("r2", { input: { orderId: 1 } }),
    );
    const answer = (await response.json()) as { cause?: { code: string; issues: unknown[] } };
    expect(answer.cause?.code).toBe("validation");
    expect(answer.cause?.issues).toContainEqual(expect.objectContaining({ path: ["orderId"] }));
  });

  test("a preview above maxPreviewBytes returns its size without its content", async () => {
    const { app } = application({ limit: 16 });
    const response = await post(
      app,
      "/actions/emails/orders.receipt/render",
      body("r3", { input }),
    );
    const preview = ((await response.json()) as { preview: Record<string, unknown> }).preview;
    expect(preview).toMatchObject({ tooLarge: true, maxPreviewBytes: 16 });
    expect(preview.size as number).toBeGreaterThan(16);
    expect(preview.html).toBeUndefined();
  });
});

describe("email.send", () => {
  test("without the dialog's confirmation it is refused, and nothing is sent or stored", async () => {
    const { app, outbox, delivered, audits } = application({});
    const response = await post(
      app,
      "/actions/emails/orders.receipt/send",
      body("s1", { input, to: "ada@example.com" }),
    );
    expect(response.status).toBe(428);
    expect(((await response.json()) as { error: string }).error).toBe(
      "RELKIT_INSPECTOR_EMAIL_SEND_UNCONFIRMED",
    );
    expect(delivered).toEqual([]);
    expect(await outbox.sent()).toEqual([]);
    expect(audits).toContainEqual(
      expect.objectContaining({ action: "email.send", outcome: "rejected" }),
    );
  });

  test("confirmed, it goes through the entry and a copy is kept in the outbox", async () => {
    const { app, outbox, delivered, audits } = application({});
    const response = await post(
      app,
      "/actions/emails/orders.receipt/send",
      body("s2", { input, to: "ada@example.com", confirmed: true }),
    );
    expect(response.status).toBe(200);
    const sent = ((await response.json()) as { sent: Record<string, unknown> }).sent;
    expect(sent).toEqual({ id: "re_1", destination: "entry", entry: "email", missing: [] });
    expect(delivered).toHaveLength(1);
    const [copy] = await outbox.sent();
    expect(copy).toMatchObject({ entry: "email", to: ["ada@example.com"], status: "sent" });
    expect(copy?.html).toContain("ord_1");
    expect(audits).toContainEqual(
      expect.objectContaining({
        action: "email.send",
        targetId: "orders.receipt",
        outcome: "applied",
      }),
    );
  });

  test("with the entry's variable missing, it goes to the outbox and names the variable", async () => {
    const { app, outbox, delivered } = application({ missing: ["RESEND_API_KEY"] });
    const destination = await app.request("/_relkit/v1/runtime/emails/orders.receipt/destination");
    expect(((await destination.json()) as { destination: unknown }).destination).toEqual({
      destination: "outbox",
      entry: "email",
      missing: ["RESEND_API_KEY"],
    });
    const response = await post(
      app,
      "/actions/emails/orders.receipt/send",
      body("s3", { input, to: "ada@example.com", confirmed: true }),
    );
    const sent = ((await response.json()) as { sent: Record<string, unknown> }).sent;
    expect(sent).toMatchObject({ destination: "outbox", missing: ["RESEND_API_KEY"] });
    expect(delivered).toEqual([]);
    expect(await outbox.sent()).toHaveLength(1);
  });

  test("a recipient that is not one address is refused", async () => {
    const { app, outbox } = application({});
    const response = await post(
      app,
      "/actions/emails/orders.receipt/send",
      body("s4", { input, to: "ada@example.com, eve@example.com", confirmed: true }),
    );
    expect(response.status).toBe(400);
    expect(await outbox.sent()).toEqual([]);
  });

  test("in production the action is refused; with the bridge disabled it is absent", async () => {
    const outbox = createLocalEmailOutbox();
    const production = new Hono();
    installInspectorEndpoints(production, {
      mode: "production",
      enabled: true,
      authorize: () => true,
      getActiveGeneration: () => ({ ...identity, actions: {} }),
    } as never);
    const refused = await post(
      production,
      "/actions/emails/orders.receipt/send",
      body("p1", { input, to: "ada@example.com", confirmed: true }),
    );
    expect(refused.status).toBe(403);
    const disabled = new Hono();
    installInspectorEndpoints(disabled, { mode: "production" });
    const absent = await post(
      disabled,
      "/actions/emails/orders.receipt/send",
      body("p2", { input, to: "ada@example.com", confirmed: true }),
    );
    expect(absent.status).toBe(404);
    expect(await outbox.sent()).toEqual([]);
  });
});

describe("the outbox read", () => {
  test("lists what the outbox holds in send order, with status, time and body", async () => {
    const { app, outbox } = application({ missing: ["RESEND_API_KEY"] });
    const provider = outbox.provider("orders.receipt", "email");
    const message = (subject: string, scheduledAt?: Date) =>
      ({
        from: "shop@example.com",
        to: ["ada@example.com"],
        cc: [],
        bcc: [],
        subject,
        html: `<p>${subject}</p>`,
        text: subject,
        headers: {},
        tags: {},
        attachments: [],
        ...(scheduledAt === undefined ? {} : { scheduledAt }),
      }) as never;
    const signal = new AbortController().signal;
    await provider.send(message("First"), { signal } as never);
    const later = await provider.send(message("Later", new Date("2030-01-01T09:00:00Z")), {
      signal,
    } as never);
    await provider.cancel!(later.id, { signal } as never);
    const response = await app.request("/_relkit/v1/runtime/emails/outbox");
    const read = ((await response.json()) as { outbox: { available: boolean; emails: any[] } })
      .outbox;
    expect(read.available).toBe(true);
    expect(read.emails.map((email) => [email.subject, email.status])).toEqual([
      ["First", "sent"],
      ["Later", "canceled"],
    ]);
    expect(read.emails[1].scheduledAt).toBe("2030-01-01T09:00:00.000Z");
    expect(read.emails[0].html).toBe("<p>First</p>");
  });

  test("an application without an outbox returns no email and the reason", async () => {
    const app = new Hono();
    installInspectorEndpoints(app, {
      getActiveGeneration: () => ({
        ...identity,
        actions: {
          emails: createInspectorEmailActions({
            emails: {},
            bindings: () => ({}),
            entryBindings: () => ({}),
            outbox: () => undefined,
            missingVariables: () => [],
          }),
        },
      }),
    });
    const read = (
      (await (await app.request("/_relkit/v1/runtime/emails/outbox")).json()) as {
        outbox: Record<string, unknown>;
      }
    ).outbox;
    expect(read).toMatchObject({ available: false, emails: [] });
    expect(read.reason).toContain("relkit dev");
  });
});

describe("pdf.render", () => {
  test("passes a preview size and returns the bytes, page count, size and file name", async () => {
    const { app, pdfCalls } = application({});
    const response = await post(
      app,
      "/actions/pdfs/orders.invoice/render",
      body("d1", { input: { orderId: "ord_1" }, size: "letter" }),
    );
    expect(response.status).toBe(200);
    const pdf = ((await response.json()) as { pdf: Record<string, unknown> }).pdf;
    expect(pdf).toMatchObject({
      filename: "invoice-ord_1.pdf",
      size: PDF.byteLength,
      pages: 2,
      pageSize: "letter",
      tooLarge: false,
    });
    expect(atob(pdf.content as string)).toStartWith("%PDF");
    expect(pdfCalls).toEqual([
      expect.objectContaining({ pdfId: "orders.invoice", size: "letter" }),
    ]);
    const invalid = await post(
      app,
      "/actions/pdfs/orders.invoice/render",
      body("d2", { input: {}, size: "a3" }),
    );
    expect(invalid.status).toBe(400);
  });

  test("above maxPreviewBytes it returns the size alone, and the bytes for a download", async () => {
    const { app } = application({ limit: 32 });
    const preview = (
      (await (
        await post(app, "/actions/pdfs/orders.invoice/render", body("d3", { input: {} }))
      ).json()) as { pdf: Record<string, unknown> }
    ).pdf;
    expect(preview).toMatchObject({ tooLarge: true, size: PDF.byteLength });
    expect(preview.content).toBeUndefined();
    const download = (
      (await (
        await post(
          app,
          "/actions/pdfs/orders.invoice/render",
          body("d4", { input: {}, download: true }),
        )
      ).json()) as { pdf: Record<string, unknown> }
    ).pdf;
    expect(typeof download.content).toBe("string");
  });

  test("an unknown PDF is not found", async () => {
    const { app } = application({});
    const response = await post(app, "/actions/pdfs/orders.missing/render", body("d5"));
    expect(response.status).toBe(404);
  });
});

test("actions outside the vocabulary are refused: no other email action and no bucket write", async () => {
  const { app } = application({});
  for (const path of [
    "/actions/emails/orders.receipt/delete",
    "/actions/pdfs/orders.invoice/save",
    "/actions/buckets/assets/put",
    "/actions/bucket/assets/put",
  ]) {
    const response = await post(app, path, body(path, { input }));
    expect(response.status, path).toBe(404);
  }
});
