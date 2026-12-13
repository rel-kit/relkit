/**
 * A render is a span of the invocation, its result is an email attachment and a bucket object as
 * it is, and a handler reaches only the PDFs it declared.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { createBucketClient } from "../../src/buckets/index.ts";
import { createEmailClient } from "../../src/emails/client.ts";
import type { DependencyBridge, DependencyBridgeOptions } from "../../src/engine/dependencies.ts";
import {
  buildDependencyClients,
  DependencyNotConfiguredError,
} from "../../src/engine/dependencies.ts";
import { createPdfClient } from "../../src/pdfs/client.ts";
import { PdfFontMissingError } from "../../src/pdfs/runtime-errors.ts";
import { createLocalBucketProvider } from "../../src/providers-local/buckets/provider.ts";
import { entryBinding, receipt, recordingProvider } from "../emails/fixtures/clients.ts";
import { binding, invoice } from "./fixtures/pdfs.ts";
import { page } from "./fixtures/templates.tsx";

const input = { orderId: "ord_1042", lines: ["Keyboard"] };

/** A bridge that records each call's options and wraps a failure, as the invocation's does. */
function recordingBridge() {
  const calls: DependencyBridgeOptions[] = [];
  const bridge: DependencyBridge = {
    run: async (operation, options) => {
      calls.push(options ?? {});
      try {
        return await operation();
      } catch (cause) {
        throw new Error("wrapped by the bridge", { cause });
      }
    },
    runVoid: async (operation) => operation(),
  };
  return { bridge, calls };
}

describe("span", () => {
  test("a render runs inside a span that names the PDF and its page size", async () => {
    const { bridge, calls } = recordingBridge();
    await createPdfClient(invoice, binding(), { bridge }).render(input);
    expect(calls).toEqual([
      {
        name: "relkit.pdf.render",
        kind: "internal",
        attributes: { "relkit.pdf.id": "orders.invoice", "relkit.pdf.size": "a4" },
      },
    ]);
  });

  test("a failed render reaches the caller as its own error, not the bridge's", async () => {
    const { bridge } = recordingBridge();
    const client = createPdfClient(
      invoice,
      binding(page(() => <p style={{ fontFamily: "Roboto" }}>x</p>) as never),
      { bridge },
    );
    await expect(client.render(input)).rejects.toBeInstanceOf(PdfFontMissingError);
  });
});

describe("the result", () => {
  const roots: string[] = [];
  afterAll(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))));

  test("is an attachment of an email's send with no conversion", async () => {
    const pdf = await createPdfClient(invoice, binding()).render(input);
    const { messages, provider } = recordingProvider();
    const email = createEmailClient(receipt, entryBinding(provider, {}, { emailFrom: "a@b.co" }));
    await email.send({
      to: "ada@example.com",
      input: { orderId: "ord_1042", total: 1 },
      attachments: [pdf],
    });
    expect(messages[0]!.attachments).toEqual([
      { filename: "invoice-ord_1042.pdf", bytes: pdf.bytes, contentType: "application/pdf" },
    ]);
  });

  test("is stored by a bucket's put under its file name with application/pdf", async () => {
    const pdf = await createPdfClient(invoice, binding()).render(input);
    const root = await mkdtemp(join(tmpdir(), "relkit-pdf-bucket-"));
    roots.push(root);
    const bucket = createBucketClient({
      ownerId: "orders.invoice-function",
      bucketId: "receipts",
      source: createLocalBucketProvider(root),
    });
    await bucket.put(pdf.filename, pdf.bytes, { contentType: pdf.contentType });
    expect((await bucket.head("invoice-ord_1042.pdf"))?.contentType).toBe("application/pdf");
    expect(await bucket.get("invoice-ord_1042.pdf")).toEqual(pdf.bytes);
  });
});

describe("context.pdfs", () => {
  test("a declared PDF renders through the binding the host gives it", async () => {
    const clients = buildDependencyClients({
      ownerId: "orders.invoice-function",
      dependencies: { pdfs: { invoice } },
      sources: { pdfs: { invoice: binding() } },
    } as never) as unknown as { pdfs: Record<string, ReturnType<typeof createPdfClient>> };
    const pdf = await clients.pdfs.invoice!.render(input);
    expect(pdf.filename).toBe("invoice-ord_1042.pdf");
  });

  test("a declared PDF the host bound nothing to fails as not configured", async () => {
    const clients = buildDependencyClients({
      ownerId: "orders.invoice-function",
      dependencies: { pdfs: { invoice } },
      sources: {},
    } as never) as unknown as { pdfs: Record<string, ReturnType<typeof createPdfClient>> };
    await expect(clients.pdfs.invoice!.render(input)).rejects.toBeInstanceOf(
      DependencyNotConfiguredError,
    );
  });
});
