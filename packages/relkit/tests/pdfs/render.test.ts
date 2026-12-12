/** `render` validates, renders the template with its footer at the page size and names the file. */
import { describe, expect, test } from "vitest";
import { createPdfClient } from "../../src/pdfs/client.ts";
import { definePdf } from "../../src/pdfs/define-pdf.ts";
import { SchemaValidationError, s } from "../../src/schema/index.ts";
import { binding, invoice, readPdf, twoPages } from "./fixtures/pdfs.ts";
import { page, withFooter, withoutFooter } from "./fixtures/templates.tsx";

const A4 = { width: 595, height: 842 };
const LETTER = { width: 612, height: 792 };

describe("render", () => {
  test("returns the bytes of a PDF at the page size, the file name and application/pdf", async () => {
    const pdf = await createPdfClient(invoice, binding()).render({
      orderId: "ord_1042",
      lines: ["Keyboard"],
    });
    expect(pdf.filename).toBe("invoice-ord_1042.pdf");
    expect(pdf.contentType).toBe("application/pdf");
    expect(new TextDecoder().decode(pdf.bytes.subarray(0, 5))).toBe("%PDF-");
    const pages = await readPdf(pdf.bytes);
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject(A4);
    expect(pages[0]!.text).toContain("Invoice ord_1042");
    expect(Object.isFrozen(pdf)).toBe(true);
  });

  test("a letter descriptor renders letter pages and a text file name", async () => {
    const letter = definePdf({
      id: "orders.invoice",
      input: s.object({ orderId: s.string(), lines: s.array(s.string()) }),
      size: "letter",
      filename: "invoice.pdf",
    });
    const pdf = await createPdfClient(letter, binding()).render({ orderId: "a", lines: [] });
    expect(pdf.filename).toBe("invoice.pdf");
    expect((await readPdf(pdf.bytes))[0]).toMatchObject(LETTER);
  });

  test("an invalid input fails with its issues and loads no template", async () => {
    let loads = 0;
    const client = createPdfClient(
      invoice,
      binding(() => (loads++, withFooter())),
    );
    await expect(client.render({ orderId: 1042 } as never)).rejects.toBeInstanceOf(
      SchemaValidationError,
    );
    expect(loads).toBe(0);
  });
});

describe("Footer", () => {
  test("repeats on every page with the page number and the page count", async () => {
    const pdf = await createPdfClient(invoice, binding(withFooter)).render({
      orderId: "ord_1",
      lines: twoPages,
    });
    const pages = await readPdf(pdf.bytes);
    expect(pages).toHaveLength(2);
    expect(pages[0]!.text).toMatch(/ord_1 page 1 of 2$/);
    expect(pages[1]!.text).toMatch(/ord_1 page 2 of 2$/);
  });

  test("a template without a footer renders with no footer", async () => {
    const pdf = await createPdfClient(invoice, binding(withoutFooter)).render({
      orderId: "ord_1",
      lines: twoPages,
    });
    const pages = await readPdf(pdf.bytes);
    expect(pages).toHaveLength(2);
    expect(pages.map((entry) => entry.text).join("")).not.toContain("page 1 of");
  });

  test("a template without a component as its default export fails", async () => {
    const client = createPdfClient(
      invoice,
      binding(async () => ({ default: "invoice" })),
    );
    await expect(client.render({ orderId: "a", lines: [] })).rejects.toThrow(
      "The template of PDF orders.invoice has no component as its default export.",
    );
  });
});

describe("theme", () => {
  test("the schema's default reaches the template as props.theme", async () => {
    const pdf = await createPdfClient(invoice, binding()).render({ orderId: "a", lines: [] });
    expect((await readPdf(pdf.bytes))[0]!.text).toContain("Theme light");
  });

  test("a render with theme dark gives the template props.theme dark", async () => {
    const pdf = await createPdfClient(invoice, binding()).render({
      orderId: "a",
      lines: [],
      theme: "dark",
    });
    expect((await readPdf(pdf.bytes))[0]!.text).toContain("Theme dark");
  });

  test("the template reads its props as the validated input", async () => {
    let received: unknown;
    const client = createPdfClient(
      invoice,
      binding(page((props?: unknown) => ((received = props), "x")) as never),
    );
    await client.render({ orderId: "a", lines: [] });
    expect(received).toEqual({ orderId: "a", lines: [], theme: "light" });
  });
});
