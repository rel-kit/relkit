import type { InferInput, StandardSchemaV1 } from "../schema/index.js";
import type { PdfEngine } from "./engine.js";

/** What `render` returns. It is an email attachment as it is, and the arguments of a bucket's
 * `put`: `put(pdf.filename, pdf.bytes, { contentType: pdf.contentType })`.
 * @example const pdf: RenderedPdf = await context.pdfs.invoice.render(input);
 * @experimental PDFs are Labs and can change in any release.
 */
export interface RenderedPdf {
  /** The document's bytes. */
  readonly bytes: Uint8Array;
  /** The file name the descriptor's `filename` gives for this input. */
  readonly filename: string;
  /** Always `application/pdf`. */
  readonly contentType: "application/pdf";
}

/** The client of one PDF, `context.pdfs.<name>`.
 * @example const pdf = await context.pdfs.invoice.render({ orderId: "ord_1042" });
 * @experimental PDFs are Labs and can change in any release.
 */
export interface PdfClient<Input> {
  /** Validates the input, renders the template and returns the document.
   * @throws SchemaValidationError, before anything renders, when the input fails the schema. */
  readonly render: (input: Input) => Promise<RenderedPdf>;
}

/** The client of a PDF whose input is not known.
 * @example const client: PdfClientAny = context.pdfs.invoice;
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfClientAny = PdfClient<unknown>;

/** The client of a PDF descriptor type.
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfClientFor<Descriptor> = Descriptor extends { readonly input: infer Input }
  ? Input extends StandardSchemaV1
    ? PdfClient<InferInput<Input>>
    : PdfClientAny
  : PdfClientAny;

/** The PDF clients of a handler, one per name it declared under `dependencies.pdfs`.
 * @example const pdfs: PdfClients<typeof dependencies.pdfs> = context.pdfs;
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfClients<M> = {
  readonly [Name in keyof NonNullable<M> & string]: PdfClientFor<NonNullable<M>[Name]>;
};

/** Imports a PDF's template module: its default export, and an optional `Footer`.
 * @example const loader: PdfTemplateLoader = () => import("./invoice.js");
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfTemplateLoader = () => Promise<{
  readonly default: unknown;
  readonly Footer?: unknown;
}>;

/** The fonts a render can use, registered with the engine once per server.
 * @experimental PDFs are Labs and can change in any release. */
export interface PdfFonts {
  /** The family every text falls back to. */
  readonly fallback: string;
  /** Every family a registered file provides, in registration order. */
  readonly families: readonly string[];
}

/** What the server gives each PDF: its template, its fonts and the files its images read.
 * @example const binding: PdfBinding = { loadTemplate, fonts, readImage };
 * @experimental PDFs are Labs and can change in any release.
 */
export interface PdfBinding {
  readonly loadTemplate: PdfTemplateLoader;
  /** Loads the engine; the server's binding owns the one import of `takumi-pdf`. */
  readonly engine: () => Promise<PdfEngine>;
  /** Registers the fonts on the first call and returns them; later calls return the same. */
  readonly fonts: () => Promise<PdfFonts>;
  /** Reads an image by its path under `src/templates/pdfs/`; undefined when no file is there. */
  readonly readImage: (path: string) => Promise<Uint8Array | undefined>;
}
