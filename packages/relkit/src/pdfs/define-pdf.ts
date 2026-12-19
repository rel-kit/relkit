/**
 * Defines a PDF: data that names its input, page size, file name and template, and loads no
 * template or engine. The compiler finds the template by the descriptor's file name.
 */
import { createUnboundIdentity } from "../invocation/index.js";
import { createDescriptorBase, deepFreeze } from "../contracts/index.js";
import {
  assertExamples,
  assertTemplateName,
  assertTemplateOptions,
  assertTextOrFunction,
} from "../contracts/template-descriptor.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import type { DefinePdfOptions, PdfDescriptor, PdfPageSize } from "./define-pdf.types.js";
import { keepDefinition } from "../invocation/kept-definition.js";

const OPTIONS: ReadonlySet<string> = new Set([
  "id",
  "input",
  "size",
  "filename",
  "examples",
  "template",
  "title",
  "description",
  "tags",
]);

const SIZES: ReadonlySet<PdfPageSize> = new Set<PdfPageSize>([
  "a3",
  "a4",
  "a5",
  "b4",
  "b5",
  "jis-b4",
  "jis-b5",
  "ledger",
  "legal",
  "letter",
]);

/** Defines a PDF. Put it in `pdfs/<name>.pdf.ts` and its template in
 * `src/templates/pdfs/<name>.tsx`; set `template` only when the names differ.
 * @param options - The id, the input schema, the page size, the file name and the optional
 * examples and template.
 * @returns An immutable descriptor that handlers declare under `dependencies.pdfs`.
 * @throws TypeError for an unknown option, `connection`, an input that is not a Standard Schema,
 * an unknown page size or a malformed field.
 * @example
 * export const invoice = definePdf({
 *   input: z.object({ orderId: z.string() }),
 *   size: "a4",
 *   filename: ({ orderId }) => `invoice-${orderId}.pdf`,
 *   examples: { first: { orderId: "ord_1042" } },
 * });
 * @experimental PDFs are Labs and can change in any release.
 */
export function definePdf<const Id extends string, const Input extends StandardSchemaV1>(
  options: DefinePdfOptions<Id, Input>,
): PdfDescriptor<Id, Input> {
  if (options !== null && typeof options === "object" && "connection" in options)
    throw new TypeError('"connection" is not a definePdf option: a PDF has no provider.');
  assertTemplateOptions("definePdf", options, OPTIONS);
  if (!SIZES.has(options.size))
    throw new TypeError(`definePdf size must be one of ${[...SIZES].join(", ")}.`);
  assertTextOrFunction("definePdf", "filename", options.filename, true);
  assertExamples("definePdf", options.examples);
  assertTemplateName("definePdf", options.template);
  const base = createDescriptorBase("pdf", (options.id ?? createUnboundIdentity()) as Id, options);
  return keepDefinition(
    deepFreeze({
      ...base,
      input: options.input,
      size: options.size,
      filename: options.filename,
      ...(options.examples === undefined
        ? {}
        : { examples: { ...options.examples }, exampleOrder: Object.keys(options.examples) }),
      ...(options.template === undefined ? {} : { template: options.template }),
    }),
    definePdf,
    options,
  ) as PdfDescriptor<Id, Input>;
}
