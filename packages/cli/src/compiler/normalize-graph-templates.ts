/**
 * The graph data of an email or a PDF: its input schema, examples and the template file it renders
 * with. The template is `src/templates/emails/<template ?? name>.tsx` for an email and
 * `src/templates/pdfs/<template ?? name>.tsx` for a PDF, where `name` is the descriptor's file name
 * without its suffix. Discovery reads the descriptor only; it never loads the template.
 */
import { clean } from "./normalize-graph-utils.js";
import { schema, text } from "./normalize-graph-node-support.js";
import type { NormalizedDescriptor, NormalizationWork } from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/** The template a descriptor renders with. */
export interface DescriptorTemplate {
  readonly kind: "email" | "pdf";
  /** The template name: the file name in the templates folder, without `.tsx`. */
  readonly name: string;
  /** Project-relative path, `src/templates/emails/<name>.tsx` or `src/templates/pdfs/<name>.tsx`. */
  readonly path: string;
  /** Whether the descriptor names its template with `template`. */
  readonly named: boolean;
}

/**
 * Projects the graph fields of an email or a PDF descriptor. Examples are a list of named inputs,
 * so the graph keeps the order they are declared in.
 * @param descriptor - Normalized `email` or `pdf` descriptor.
 * @param work - Invocation-owned normalization state holding the schema index.
 * @returns The node fields beside `id`, `kind`, `source` and `domainId`.
 */
export function templateNodeData(
  descriptor: NormalizedDescriptor,
  work: NormalizationWork,
): Record<string, unknown> {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  const template = descriptorTemplate(descriptor);
  const profile = text(value.profile);
  return {
    input: schema(work, descriptor, "input"),
    ...(isRecord(value.examples)
      ? { examples: orderedExamples(value.examples, value.exampleOrder) }
      : {}),
    template: template.path,
    ...(template.kind === "pdf" ? { size: text(value.size) ?? "a4" } : {}),
    ...(template.kind === "email" && profile !== undefined ? { profile } : {}),
  };
}

/**
 * Lists named examples in the order the descriptor declared them. The evaluator's snapshot sorts
 * object keys, so the descriptor records the declared names in `exampleOrder`.
 * @param examples - Examples by name.
 * @param order - Declared names, when recorded.
 * @returns Each example once, declared names first.
 */
export function orderedExamples(
  examples: Readonly<Record<string, unknown>>,
  order: unknown,
): readonly { readonly name: string; readonly input: unknown }[] {
  const declared = Array.isArray(order)
    ? order.filter((name): name is string => typeof name === "string" && name in examples)
    : [];
  const names = [...new Set([...declared, ...Object.keys(examples)])];
  return names.map((name) => ({ name, input: clean(examples[name]) }));
}

/**
 * Resolves the template of an email or a PDF descriptor from its `template` or its file name.
 * @param descriptor - Normalized `email` or `pdf` descriptor with its source location.
 * @returns The template's name, path and whether the descriptor names it.
 */
export function descriptorTemplate(descriptor: {
  readonly kind: string;
  readonly value: unknown;
  readonly source: { readonly file: string };
}): DescriptorTemplate {
  const kind = descriptor.kind === "pdf" ? "pdf" : "email";
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  const named = text(value.template);
  const name = named ?? descriptorName(descriptor.source.file, kind);
  return { kind, name, path: templatePath(kind, name), named: named !== undefined };
}

/**
 * Builds the project-relative path of a template.
 * @param kind - `email` or `pdf`.
 * @param name - Template name, a bare file name without `.tsx`.
 * @returns `src/templates/emails/<name>.tsx` or `src/templates/pdfs/<name>.tsx`.
 */
export function templatePath(kind: "email" | "pdf", name: string): string {
  return `${TEMPLATE_FOLDERS[kind]}/${name}.tsx`;
}

/** The folder of each kind's templates; only a file directly in it is a template. */
export const TEMPLATE_FOLDERS = Object.freeze({
  email: "src/templates/emails",
  pdf: "src/templates/pdfs",
} as const);

/**
 * Reads the descriptor's file name without its `.email.ts` or `.pdf.ts` suffix.
 * @param file - Project-relative descriptor file.
 * @param kind - `email` or `pdf`.
 * @returns The bare name, such as `order-receipt`.
 */
function descriptorName(file: string, kind: "email" | "pdf"): string {
  const base = file.split("/").at(-1) ?? "";
  return base.replace(/\.(?:[cm]?[jt]sx?)$/i, "").replace(new RegExp(`\\.${kind}$`), "");
}
