/** A function or task reaches a declared PDF as `context.pdfs.<name>`; its result attaches to an
 * email and stores in a bucket as it is. A PDF the handler does not declare is a type error. */
import { defineBucket } from "relkit/buckets";
import type { EmailAttachment } from "relkit/emails/provider";
import { defineFunction } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import type { RenderedPdf } from "relkit/pdfs";
import { s } from "relkit/schema";
import { invoice, receipt } from "./descriptors.js";
import "./registry.js";

const invoices = defineBucket({ id: "orders.invoices", visibility: "private" });

export const sendInvoice = defineFunction({
  id: "orders.send-invoice",
  input: s.object({}),
  output: s.object({ id: s.string() }),
  dependencies: { pdfs: { invoice }, emails: { receipt }, buckets: { invoices } },
  handler: async (_input, context) => {
    // `theme` has a default, so the caller may leave it out.
    const pdf = await context.pdfs.invoice.render({ orderId: "ord_1" });
    const bytes: Uint8Array = pdf.bytes;
    const type: "application/pdf" = pdf.contentType;
    const attachment: EmailAttachment = pdf;
    void [bytes, type, attachment];
    await context.buckets.invoices.put(pdf.filename, pdf.bytes, { contentType: pdf.contentType });
    const sent = await context.emails.receipt.send({
      to: "ada@example.com",
      input: { customerName: "Ada", orderId: "ord_1" },
      attachments: [pdf],
    });
    // @ts-expect-error the input requires `orderId`
    await context.pdfs.invoice.render({});
    // @ts-expect-error a PDF the function does not declare under dependencies.pdfs
    await context.pdfs.receipt.render({ orderId: "ord_1" });
    return { id: sent.id };
  },
});

export const noPdfs = defineFunction({
  id: "orders.no-pdfs",
  input: s.object({}),
  output: s.object({}),
  handler: async (_input, context) => {
    // @ts-expect-error a function with no dependencies.pdfs has no PDF client
    await context.pdfs.invoice.render({ orderId: "ord_1" });
    return {};
  },
});

export const renderTask = defineTask({
  id: "orders.render-invoice",
  version: "1",
  input: s.object({}),
  output: s.string(),
  execution: "retryable",
  dependencies: { pdfs: { invoice } },
  handler: async (_input, context) => {
    const pdf: RenderedPdf = await context.pdfs.invoice.render({ orderId: "ord_1" });
    return pdf.filename;
  },
});
