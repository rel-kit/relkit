/**
 * Renders a PDF: validates the input against its schema, loads the template through the
 * manifest's loader, expands the template and its optional `Footer`, checks the font families and
 * images they name, renders with the engine at the descriptor's page size and resolves the file
 * name. It stores nothing.
 */
import { getDescriptorIdentity } from "../invocation/index.js";
import { SchemaValidationError, validate } from "../schema/index.js";
import type { PdfBinding, PdfFonts, RenderedPdf } from "./client.types.js";
import type { PdfDescriptorAny } from "./define-pdf.types.js";
import { expandDocument, type DocumentNeeds } from "./document.js";
import {
  PdfCharacterUncoveredError,
  PdfFontMissingError,
  PdfImageUnavailableError,
} from "./runtime-errors.js";

const ELEMENT = Symbol.for("react.transitional.element");
const UNCOVERED = /^No font the text can use draws (.+?)\. Check/;

/**
 * Validates and renders one input.
 * @param descriptor - The PDF.
 * @param input - The input a caller passed.
 * @param binding - The template, fonts and image reader the server gives the PDF.
 * @returns The bytes, the file name and `application/pdf`.
 * @throws SchemaValidationError before anything renders when the input fails the schema; a coded
 *   error for a missing font family, an uncovered character or an unavailable image.
 * @example const pdf = await renderPdf(invoice, { orderId: "ord_1042" }, binding);
 * @experimental PDFs are Labs and can change in any release.
 */
export async function renderPdf(
  descriptor: PdfDescriptorAny,
  input: unknown,
  binding: PdfBinding,
): Promise<RenderedPdf> {
  const result = await validate(descriptor.input, input as never);
  if (result.issues !== undefined) throw new SchemaValidationError(result.issues);
  const value = result.value;
  const [engine, fonts, module] = await Promise.all([
    binding.engine(),
    binding.fonts(),
    binding.loadTemplate(),
  ]);
  const pdf = getDescriptorIdentity(descriptor);
  const main = expandDocument(element(component(pdf, module.default, "default"), value));
  const footer =
    module.Footer === undefined
      ? undefined
      : expandDocument(element(component(pdf, module.Footer, "Footer"), value));
  checkFamilies(pdf, fonts, [main, ...(footer === undefined ? [] : [footer])]);
  const images = await readImages(pdf, binding, [main, footer]);
  let bytes: Uint8Array;
  try {
    bytes = await engine.render(main.node, {
      size: descriptor.size,
      fontFamilies: [fonts.fallback],
      ...(images.length === 0 ? {} : { images }),
      ...(footer === undefined ? {} : { footer: footer.node }),
    });
  } catch (cause) {
    const uncovered = cause instanceof Error ? UNCOVERED.exec(cause.message) : null;
    if (uncovered?.[1] !== undefined) throw new PdfCharacterUncoveredError(pdf, uncovered[1]);
    throw cause;
  }
  const filename =
    typeof descriptor.filename === "function" ? descriptor.filename(value) : descriptor.filename;
  return Object.freeze({ bytes, filename, contentType: "application/pdf" as const });
}

function component(pdf: string, value: unknown, name: string): unknown {
  if (typeof value !== "function")
    throw new TypeError(
      `The template of PDF ${pdf} has no component as its ${name === "default" ? "default export" : `${name} export`}.`,
    );
  return value;
}

function element(type: unknown, props: unknown): unknown {
  return { $$typeof: ELEMENT, type, props, key: null };
}

function checkFamilies(pdf: string, fonts: PdfFonts, documents: readonly DocumentNeeds[]): void {
  const known = new Set(fonts.families.map((family) => family.toLowerCase()));
  for (const document of documents)
    for (const family of document.families)
      if (!known.has(family.toLowerCase()))
        throw new PdfFontMissingError(pdf, family, fonts.families);
}

async function readImages(
  pdf: string,
  binding: PdfBinding,
  documents: readonly (DocumentNeeds | undefined)[],
): Promise<{ readonly src: string; readonly data: Uint8Array }[]> {
  const sources = new Set(documents.flatMap((document) => [...(document?.images ?? [])]));
  const images: { readonly src: string; readonly data: Uint8Array }[] = [];
  for (const src of sources) {
    if (/^data:/i.test(src)) continue;
    if (/^[a-z][a-z\d+.-]*:/i.test(src) || src.startsWith("//"))
      throw new PdfImageUnavailableError(pdf, src, "remote");
    const path = imagePath(src);
    if (path === undefined) throw new PdfImageUnavailableError(pdf, src, "outside");
    const data = await binding.readImage(path);
    if (data === undefined) throw new PdfImageUnavailableError(pdf, src, "missing");
    images.push({ src, data });
  }
  return images;
}

/** The path under `src/templates/pdfs/`, or undefined when it leaves that folder. */
function imagePath(src: string): string | undefined {
  if (src.startsWith("/") || src.includes("\\")) return undefined;
  const parts: string[] = [];
  for (const part of src.split(/[?#]/, 1)[0]!.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") return undefined;
    parts.push(part);
  }
  return parts.length === 0 ? undefined : parts.join("/");
}
