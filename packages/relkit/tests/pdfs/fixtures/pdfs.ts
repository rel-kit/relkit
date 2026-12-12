/** Shared fixtures of the PDF tests: descriptors, bindings over real files and a PDF reader. */
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PdfBinding, PdfTemplateLoader } from "../../../src/pdfs/client.types.ts";
import { definePdf } from "../../../src/pdfs/define-pdf.ts";
import { createPdfBindings } from "../../../src/pdfs/server-bindings.ts";
import { s } from "../../../src/schema/index.ts";
import { withFooter } from "./templates.tsx";

const FONTS = resolve(import.meta.dirname, "../../../assets/fonts");
const ASSETS = resolve(import.meta.dirname);

export const invoice = definePdf({
  id: "orders.invoice",
  input: s.object({
    orderId: s.string(),
    lines: s.array(s.string()),
    theme: s.union([s.literal("light"), s.literal("dark")]).default("light"),
  }),
  size: "a4",
  filename: ({ orderId }) => `invoice-${orderId}.pdf`,
});

/** Lines that fill two A4 pages of the invoice template. */
export const twoPages = Array.from({ length: 30 }, (_, index) => `Line ${index + 1}`);

/**
 * Binds one PDF over the default font in `assets/fonts` and the files of `fixtures/`.
 * @param loadTemplate - The template's loader.
 * @param fontFiles - Font files under `fixtures/`, such as `fonts/InterDisplay-Regular.woff2`.
 * @returns The binding.
 */
export function binding(
  loadTemplate: PdfTemplateLoader = withFooter,
  fontFiles: readonly string[] = [],
): PdfBinding {
  const bindings = createPdfBindings({
    graph: { nodes: [{ kind: "pdf", id: "orders.invoice" }] },
    templates: { "orders.invoice": loadTemplate },
    readDefaultFont: async (file) => new Uint8Array(await readFile(join(FONTS, file))),
    listFonts: async () => fontFiles,
    readAsset: async (path) => {
      try {
        return new Uint8Array(await readFile(join(ASSETS, path)));
      } catch {
        return undefined;
      }
    },
  });
  return bindings["orders.invoice"]!;
}

/** One page of a rendered PDF: its size in points and its text. */
export interface PdfPage {
  readonly width: number;
  readonly height: number;
  readonly text: string;
}

/**
 * Opens PDF bytes with pdf.js.
 * @param bytes - The document.
 * @returns Its pages and the font names it embeds.
 */
export async function readPdf(bytes: Uint8Array): Promise<readonly PdfPage[]> {
  const document = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages: PdfPage[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const [, , width, height] = page.view;
    const content = await page.getTextContent();
    const text = content.items.map((item) => ("str" in item ? item.str : "")).join("");
    pages.push({ width: Math.round(width!), height: Math.round(height!), text });
  }
  await document.cleanup();
  return pages;
}

/**
 * The font names a PDF embeds, such as `ABCDEF+Inter-Regular`.
 * @param bytes - The document.
 * @returns The names, without the subset prefix.
 */
export function embeddedFonts(bytes: Uint8Array): readonly string[] {
  const text = Buffer.from(bytes).toString("latin1");
  const names = new Set<string>();
  for (const match of text.matchAll(/\/BaseFont\s*\/[A-Z]{6}\+([\w-]+)/g)) names.add(match[1]!);
  return [...names].sort();
}
