/**
 * Reads a rendered PDF for the build, start and image tests: each page's size and text, through
 * the pdfjs-dist that `relkit` declares for its own PDF tests, and the fonts the bytes embed.
 */
import { resolve } from "node:path";

const PDFJS = resolve(import.meta.dir, "../../relkit/node_modules/pdfjs-dist/legacy/build/pdf.mjs");

/** The part of pdfjs-dist these tests read. */
interface PdfJs {
  getDocument(source: { data: Uint8Array; verbosity: number }): {
    promise: Promise<{
      numPages: number;
      getPage(number: number): Promise<{
        view: number[];
        getTextContent(): Promise<{ items: readonly object[] }>;
      }>;
      cleanup(): Promise<void>;
    }>;
  };
}

/** What a test compares between two renders of one input. */
export interface PdfSummary {
  readonly pages: readonly {
    readonly width: number;
    readonly height: number;
    readonly text: string;
  }[];
  readonly fonts: readonly string[];
}

/**
 * Reads the pages and fonts of a PDF.
 * @param base64 - The document, as the test handler returns it.
 * @returns Its pages in order and its embedded fonts, without subset prefixes, sorted.
 */
export async function readPdfSummary(base64: string): Promise<PdfSummary> {
  const bytes = Buffer.from(base64, "base64");
  const { getDocument } = (await import(PDFJS)) as PdfJs;
  const document = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages: { width: number; height: number; text: string }[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const [, , width, height] = page.view;
    const content = await page.getTextContent();
    const text = content.items.map((item) => ("str" in item ? String(item.str) : "")).join("");
    pages.push({ width: Math.round(width ?? 0), height: Math.round(height ?? 0), text });
  }
  await document.cleanup();
  const fonts = new Set<string>();
  for (const match of bytes.toString("latin1").matchAll(/\/BaseFont\s*\/(?:[A-Z]{6}\+)?([\w-]+)/gu))
    fonts.add(match[1] ?? "");
  return { pages, fonts: [...fonts].sort() };
}
