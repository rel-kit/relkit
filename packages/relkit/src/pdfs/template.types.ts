import type { InferOutput, StandardSchemaV1 } from "../schema/index.js";

/** The validated input of a PDF descriptor type. */
type PdfInputOf<Descriptor> = Descriptor extends { readonly input: infer Input }
  ? Input extends StandardSchemaV1
    ? InferOutput<Input>
    : never
  : never;

/** The props of a PDF template: the input type of the PDF with that id, read from the generated
 * registry, so a template imports no file of a service. An id no PDF has is one error, on the id.
 * @example export default function Invoice(props: TemplateProps<"orders.invoice">) {}
 * @experimental PDFs are Labs and can change in any release.
 */
export type TemplateProps<Id extends keyof Relkit.Pdfs> = [Id] extends [keyof Relkit.Pdfs]
  ? PdfInputOf<Relkit.Pdfs[Id]>
  : // A wrong id already fails the constraint; `any` keeps that the only error.
    any;

/** The type of a component that accepts the props of the PDF with that id. The generated
 * `template-checks.ts` asserts each PDF template against it.
 * @example null! as typeof Invoice satisfies TemplateFor<"orders.invoice">;
 * @experimental PDFs are Labs and can change in any release.
 */
export type TemplateFor<Id extends keyof Relkit.Pdfs> = (props: TemplateProps<Id>) => unknown;
