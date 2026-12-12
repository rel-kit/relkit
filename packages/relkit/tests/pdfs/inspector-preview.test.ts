/**
 * The Inspector's PDF preview (task 8.1 of add-emails-and-pdfs): `pdf.render` with a preview size
 * renders a copy of the descriptor at that size, while the handler's client keeps the descriptor's
 * size, and the bridge counts the pages of a real document.
 */
import { expect, test } from "vitest";
import { createPdfClient } from "../../src/pdfs/client.ts";
import { createInspectorPdfActions } from "../../src/inspector-api/template-authority.ts";
import { pdfPageCount } from "../../src/inspector-api/template-actions.ts";
import { binding, invoice, readPdf, twoPages } from "./fixtures/pdfs.ts";

const A4 = { width: 595, height: 842 };
const LETTER = { width: 612, height: 792 };
const input = { orderId: "ord_1042", lines: twoPages };

test("a Letter preview of an A4 descriptor renders Letter pages; the client still renders A4", async () => {
  const pdfs = createInspectorPdfActions({
    pdfs: { "orders.invoice": invoice },
    bindings: () => ({ "orders.invoice": binding() }),
  });
  const preview = await pdfs.render({ pdfId: "orders.invoice", input, size: "letter" });
  expect(preview.filename).toBe("invoice-ord_1042.pdf");
  const pages = await readPdf(preview.bytes);
  expect(pages[0]).toMatchObject(LETTER);
  expect(pdfPageCount(preview.bytes)).toBe(pages.length);
  const handler = await createPdfClient(invoice, binding()).render(input);
  const handlerPages = await readPdf(handler.bytes);
  expect(handlerPages[0]).toMatchObject(A4);
  expect(pdfPageCount(handler.bytes)).toBe(handlerPages.length);
  expect(handlerPages.length).toBeGreaterThan(1);
});

test("an unknown PDF is refused as not declared", async () => {
  const pdfs = createInspectorPdfActions({ pdfs: {}, bindings: () => ({}) });
  expect(await pdfs.exists?.("orders.invoice")).toBe(false);
  await expect(pdfs.render({ pdfId: "orders.invoice", input })).rejects.toMatchObject({
    code: "RELKIT_INSPECTOR_ACTION_NOT_FOUND",
  });
});
