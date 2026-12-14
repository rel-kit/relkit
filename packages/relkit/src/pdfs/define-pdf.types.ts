import type { DescriptorBase, DescriptorMetadata } from "../contracts/index.js";
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/index.js";

declare global {
  namespace Relkit {
    /** Generated: one key per file directly in `src/templates/pdfs/`, without `.tsx`.
     * @experimental PDFs are Labs and can change in any release. */
    interface PdfTemplates {}
    /** Generated: the type of each PDF's descriptor, by its id.
     * @experimental PDFs are Labs and can change in any release. */
    interface Pdfs {}
  }
}

/** The page sizes a PDF can declare.
 * @example const size: PdfPageSize = "a4";
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfPageSize =
  "a3" | "a4" | "a5" | "b4" | "b5" | "jis-b4" | "jis-b5" | "ledger" | "legal" | "letter";

/** A file name, or a function of the PDF's validated input that returns it.
 * @example const filename: PdfFilename<{ orderId: string }> = ({ orderId }) => `invoice-${orderId}.pdf`;
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfFilename<Props> = string | ((input: Props) => string);

/** A template name of the application: a file directly in `src/templates/pdfs/`, without
 * `.tsx`. Any string when the generated registry names no template.
 * @example const template: PdfTemplateName = "invoice";
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfTemplateName = [keyof Relkit.PdfTemplates] extends [never]
  ? string
  : Extract<keyof Relkit.PdfTemplates, string>;

/** Immutable PDF descriptor returned by `definePdf`. It is data: it holds no template and loads
 * no engine.
 * @example const pdf: PdfDescriptor<"orders.invoice", typeof input> = invoice;
 * @experimental PDFs are Labs and can change in any release.
 */
export interface PdfDescriptor<
  Id extends string = string,
  Input extends StandardSchemaV1 = StandardSchemaV1,
> extends DescriptorBase<"pdf", Id> {
  /** The input schema. */
  readonly input: Input;
  /** The page size of every page. */
  readonly size: PdfPageSize;
  /** The file name, as text or a function of the input. */
  readonly filename: PdfFilename<InferOutput<Input>>;
  /** Named example inputs, in declared order. */
  readonly examples?: Readonly<Record<string, InferInput<Input>>>;
  /** The example names in declared order, which the graph keeps. */
  readonly exampleOrder?: readonly string[];
  /** The template name, when it differs from the descriptor's file name. */
  readonly template?: string;
}

/** Any PDF descriptor when its id and input are not known.
 * @example const pdf: PdfDescriptorAny = invoice;
 * @experimental PDFs are Labs and can change in any release.
 */
export type PdfDescriptorAny = PdfDescriptor<string, StandardSchemaV1>;

/** Options of `definePdf`. A PDF has no provider, so it takes no `connection`.
 * @example const options: DefinePdfOptions<"orders.invoice", typeof input> = { id: "orders.invoice", input, size: "a4", filename: "invoice.pdf" };
 * @experimental PDFs are Labs and can change in any release.
 */
export interface DefinePdfOptions<
  Id extends string,
  Input extends StandardSchemaV1,
> extends DescriptorMetadata {
  /** Stable, unique id of the PDF, such as `orders.invoice`; a template types its props by it. */
  readonly id?: Id;
  /** A Standard Schema. It types the template's props, `filename` and `render`. A field named
   * `theme` is what the Inspector's light and dark toggle sets. */
  readonly input: Input;
  /** The page size of every page, such as `"a4"` or `"letter"`. */
  readonly size: PdfPageSize;
  /** The file name, as text or a function of the input. */
  readonly filename: PdfFilename<InferOutput<Input>>;
  /** Named example inputs for the Inspector and `relkit check`; the first loads by default. */
  readonly examples?: Readonly<Record<string, InferInput<Input>>>;
  /** The template in `src/templates/pdfs/`, without `.tsx`. Set it only when it differs from the
   * descriptor's file name. */
  readonly template?: PdfTemplateName;
}
