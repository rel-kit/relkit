import type { InspectorGraph, InspectorObject } from "./api-types";
import { schemaFields, schemaRecord, unwrapSchema, asInputSchema } from "./schema-model";

/** The kind of a template descriptor: an email or a PDF. */
export type TemplateKind = "email" | "pdf";

/** One named example input of a descriptor, in the order it was declared. */
export interface TemplateExample {
  readonly name: string;
  readonly input: unknown;
}

/** What the input pane needs of a descriptor: its kind, input schema and examples. */
export interface TemplateInputNode {
  readonly kind: TemplateKind | "notification";
  readonly input: unknown;
  readonly examples: readonly TemplateExample[];
}

/** What the detail pages read from an email or a PDF node of the graph. */
export interface TemplateNode extends TemplateInputNode {
  readonly id: string;
  readonly kind: TemplateKind;
  readonly domainId: string;
  /** Project-relative template file, such as `src/templates/emails/order-receipt.tsx`. */
  readonly template: string;
  readonly source: unknown;
  /** The PDF's declared page size, `a4` or `letter`. */
  readonly size?: string;
  readonly profile?: string;
}

/** The preview widths of the email frame, in CSS pixels; `full` fills the pane. */
export const EMAIL_WIDTHS = [375, 600, "full"] as const;
export type EmailWidth = (typeof EMAIL_WIDTHS)[number] | number;

/** The page sizes the PDF preview offers. */
export const PDF_SIZES = ["a4", "letter"] as const;
export type PdfSize = (typeof PDF_SIZES)[number];

/**
 * Finds an email or a PDF in the graph.
 * @param graph - The active graph response.
 * @param kind - `email` or `pdf`.
 * @param id - The descriptor's ID.
 * @returns The node's preview fields, or undefined when the graph has none with that ID.
 */
export function templateNode(
  graph: Pick<InspectorGraph, "nodes"> | undefined,
  kind: TemplateKind,
  id: string,
): TemplateNode | undefined {
  const node = graph?.nodes?.find((item) => item.kind === kind && item.id === id);
  return node === undefined ? undefined : templateFields(node, kind);
}

/**
 * Reads the preview fields of an email or a PDF node.
 * @param node - A graph node or a collection item.
 * @param kind - `email` or `pdf`.
 * @returns The fields the pages show.
 */
export function templateFields(node: InspectorObject, kind: TemplateKind): TemplateNode {
  const examples = Array.isArray(node.examples)
    ? node.examples.flatMap((item: unknown) => {
        const example = schemaRecord(item);
        return example !== undefined && typeof example.name === "string"
          ? [{ name: example.name, input: example.input }]
          : [];
      })
    : [];
  return {
    id: text(node.id),
    kind,
    domainId: text(node.domainId),
    input: node.input,
    examples,
    template: text(node.template),
    source: node.source,
    ...(typeof node.size === "string" ? { size: node.size } : {}),
    ...(typeof node.profile === "string" ? { profile: node.profile } : {}),
  };
}

/**
 * Turns an example input into the values `SchemaForm` edits: objects and arrays as JSON text,
 * other values as they are, null among them. A field that also takes text keeps its object, and
 * the form shows it as JSON.
 * @param schema - The descriptor's input schema.
 * @param input - The example's input.
 * @returns Values by field key.
 */
export function formValues(schema: unknown, input: unknown): Record<string, unknown> {
  const value = schemaRecord(input) ?? {};
  return Object.fromEntries(
    schemaFields(schema).flatMap((field) => {
      const given = value[field.key];
      const entry = given === undefined ? field.defaultValue : given;
      if (entry === undefined) return [];
      const isJson = entry !== null && typeof entry === "object" && !field.takesJson;
      return [[field.key, isJson ? JSON.stringify(entry, null, 2) : entry]];
    }),
  );
}

/**
 * Reads the `theme` field of a PDF's input schema, with the values that mean light and dark.
 * @param schema - The descriptor's input schema.
 * @returns The two values, or undefined when the schema has no `theme` field that takes them.
 */
export function themeField(
  schema: unknown,
): { readonly light: unknown; readonly dark: unknown } | undefined {
  const field = schemaFields(schema).find((item) => item.key === "theme");
  if (field === undefined) return undefined;
  const { options, type } = field;
  if (options !== undefined)
    return options.includes("light") && options.includes("dark")
      ? { light: "light", dark: "dark" }
      : undefined;
  if (type === "boolean") return { light: false, dark: true };
  return type === "string" ? { light: "light", dark: "dark" } : undefined;
}

/**
 * Whether the descriptor's schema declares no fields, so its input is edited as JSON.
 * @param schema - The descriptor's input schema.
 * @returns True when no form fields can be built.
 */
export function inputIsJson(schema: unknown): boolean {
  const root = schemaRecord(unwrapSchema(asInputSchema(schema)));
  return root === undefined || schemaFields(schema).length === 0;
}

/**
 * Formats a byte count for the preview's facts line.
 * @param bytes - Size in bytes.
 * @returns `812 B`, `14.2 KB` or `1.3 MB`.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Names a page size the way the preview labels it.
 * @param size - `a4` or `letter`.
 * @returns `A4` or `Letter`.
 */
export function sizeLabel(size: string): string {
  return size === "letter" ? "Letter" : size.toUpperCase();
}

/**
 * A source location for a project file, so the source link can open the template.
 * @param file - Project-relative file.
 * @returns A location at the file's first line, or undefined for an empty path.
 */
export function fileSource(
  file: string,
): { file: string; line: number; column: number } | undefined {
  return file === "" ? undefined : { file, line: 1, column: 1 };
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Pins the email's `prefers-color-scheme` media queries to the preview's theme, so its light or
 * dark styles apply whatever scheme the Inspector itself runs in. A query for the chosen scheme
 * always matches; one for the other never does.
 * @param html - The rendered email.
 * @param scheme - The preview's theme.
 * @returns The HTML the frame shows; the Source tab keeps the rendered HTML.
 */
export function withPreviewScheme(html: string, scheme: "light" | "dark"): string {
  return html.replace(
    /\(\s*prefers-color-scheme\s*:\s*(light|dark)\s*\)/gi,
    (_match, wanted: string) =>
      wanted.toLowerCase() === scheme ? "(min-width: 0px)" : "(max-width: -1px)",
  );
}
