/**
 * What `relkit check` reports about email and PDF templates: a descriptor whose template file is
 * missing, two descriptors that share a template by file name alone, a flat-layout service that
 * already holds `src/templates`, a `tsconfig.json` without the template settings, and a
 * descriptor without examples. Each reads the descriptors and the files on disk; none loads a
 * template.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import {
  descriptorTemplate,
  readTemplateTsconfig,
  TEMPLATE_CHECKS_FILE,
  templateNames,
  templateSourceFiles,
  type DescriptorTemplate,
} from "../compiler/index.js";

/** The descriptor fields the template checks read. */
export interface TemplateCheckDescriptor {
  readonly kind: string;
  readonly id: string;
  readonly value: unknown;
  readonly source: { readonly file: string; readonly line?: number; readonly column?: number };
}

/** An email or a PDF with its resolved template. */
interface Located {
  readonly descriptor: TemplateCheckDescriptor;
  readonly template: DescriptorTemplate;
}

/**
 * Reports every template finding of one check.
 * @param projectRoot - Absolute project root.
 * @param descriptors - Normalized descriptors of the application.
 * @param generatedDirectory - Project-relative directory of generated files.
 * @returns Sorted-by-caller diagnostics; none for an application without emails or PDFs.
 */
export function templateDiagnostics(
  projectRoot: string,
  descriptors: readonly TemplateCheckDescriptor[],
  generatedDirectory: string,
): readonly Diagnostic[] {
  const located = descriptors
    .filter((descriptor) => descriptor.kind === "email" || descriptor.kind === "pdf")
    .map((descriptor) => ({ descriptor, template: descriptorTemplate(descriptor) }));
  if (located.length === 0) return [];
  const names = {
    email: new Set(templateNames(projectRoot, "email")),
    pdf: new Set(templateNames(projectRoot, "pdf")),
  };
  return [
    ...folderTaken(descriptors, located),
    ...located.flatMap((entry) =>
      names[entry.template.kind].has(entry.template.name) ? [] : [missing(entry)],
    ),
    ...sharedByName(located),
    ...located.flatMap((entry) => noExamples(entry)),
    ...tsconfigSettings(projectRoot, generatedDirectory, names),
  ];
}

/** A descriptor whose template file does not exist. */
function missing({ descriptor, template }: Located): Diagnostic {
  const email = template.kind === "email";
  return createDiagnostic({
    code: email ? "RELKIT_EMAIL_TEMPLATE_MISSING" : "RELKIT_PDF_TEMPLATE_MISSING",
    severity: "error",
    message: `${email ? "Email" : "PDF"} "${descriptor.id}" renders with ${template.path}, and that file does not exist.`,
    location: at(descriptor),
    suggestion: template.named
      ? `Create ${template.path}, or set template to the name of a file directly in ${template.path.slice(0, template.path.lastIndexOf("/") + 1)}.`
      : `Create ${template.path}, or set template on the descriptor to the name of another template.`,
  });
}

/** Two or more descriptors of one kind on one template, none of which names it. */
function sharedByName(located: readonly Located[]): readonly Diagnostic[] {
  const groups = new Map<string, Located[]>();
  for (const entry of located)
    groups.set(entry.template.path, [...(groups.get(entry.template.path) ?? []), entry]);
  return [...groups.entries()]
    .filter(([, group]) => group.length > 1 && group.every((entry) => !entry.template.named))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([path, group]) => {
      const sorted = [...group].sort((left, right) =>
        left.descriptor.id.localeCompare(right.descriptor.id),
      );
      const ids = sorted.map((entry) => `"${entry.descriptor.id}"`).join(", ");
      const [first] = sorted;
      return createDiagnostic({
        code: "RELKIT_TEMPLATE_SHARED_BY_NAME",
        severity: "warning",
        message: `${ids} render with ${path} because their files share the name ${first!.template.name}, and none of them sets template.`,
        location: at(first!.descriptor),
        related: sorted.slice(1).map((entry) => at(entry.descriptor)),
        suggestion: `If they share on purpose, set template: "${first!.template.name}" on each of them. If not, rename one descriptor file.`,
      });
    });
}

/** A flat-layout service at `src/templates` in an application with an email or a PDF. */
function folderTaken(
  descriptors: readonly TemplateCheckDescriptor[],
  located: readonly Located[],
): readonly Diagnostic[] {
  const service = descriptors.find(
    (descriptor) =>
      descriptor.kind === "service" && descriptor.source.file === "src/templates/service.ts",
  );
  if (service === undefined) return [];
  const first = located[0]!.descriptor;
  return [
    createDiagnostic({
      code: "RELKIT_TEMPLATES_FOLDER_TAKEN",
      severity: "error",
      message: `The service "${service.id}" is at src/templates, where the templates of emails and PDFs such as "${first.id}" live.`,
      location: at(service),
      suggestion:
        "Rename the service folder, or run relkit migrate layout --write to move services under src/services and free src/templates.",
    }),
  ];
}

/** An email or a PDF without examples. */
function noExamples({ descriptor, template }: Located): readonly Diagnostic[] {
  const value = descriptor.value;
  const examples =
    value !== null && typeof value === "object"
      ? (value as { examples?: unknown }).examples
      : undefined;
  if (examples !== null && typeof examples === "object" && Object.keys(examples).length > 0)
    return [];
  return [
    createDiagnostic({
      code: "RELKIT_TEMPLATE_EXAMPLES_MISSING",
      severity: "warning",
      message: `${template.kind === "email" ? "Email" : "PDF"} "${descriptor.id}" has no examples, so the inspector has nothing to preview it with.`,
      location: at(descriptor),
      suggestion: "Add examples: named inputs of its input type. The first one loads by default.",
    }),
  ];
}

/** The template settings `tsconfig.json` lacks, in one diagnostic. */
function tsconfigSettings(
  projectRoot: string,
  generatedDirectory: string,
  names: Readonly<Record<"email" | "pdf", ReadonlySet<string>>>,
): readonly Diagnostic[] {
  const config = readTemplateTsconfig(projectRoot, generatedDirectory);
  if (config === undefined) return [];
  const root = projectRoot.replaceAll("\\", "/").replace(/\/+$/, "");
  const templates = (["email", "pdf"] as const).flatMap((kind) =>
    [...names[kind]].map(
      (name) => `${root}/src/templates/${kind === "email" ? "emails" : "pdfs"}/${name}.tsx`,
    ),
  );
  const missingSettings = [
    ...(config.reactJsx ? [] : ['"jsx": "react-jsx" under compilerOptions']),
    ...(templates.every((file) => config.files.has(file))
      ? []
      : ["src/templates/**/*.tsx under include"]),
    ...(config.listsChecks
      ? []
      : [`${generatedDirectory.replace(/\/+$/, "")}/${TEMPLATE_CHECKS_FILE} under files`]),
  ];
  if (missingSettings.length === 0) return [];
  return [
    createDiagnostic({
      code: "RELKIT_TEMPLATE_TSCONFIG",
      severity: "error",
      message: `tsconfig.json lacks what email and PDF templates need: ${missingSettings.join("; ")}.`,
      location: { file: "tsconfig.json", line: 1, column: 1 },
      suggestion: `Add ${missingSettings.join(", ")}.`,
    }),
  ];
}

/** The source location of a descriptor. */
function at(descriptor: TemplateCheckDescriptor) {
  return {
    file: descriptor.source.file,
    line: descriptor.source.line ?? 1,
    column: descriptor.source.column ?? 1,
  };
}

/**
 * Adds the files under `src/templates` that the configured sources do not list, so the boundary
 * of the templates root is checked; `.tsx` files are not in the default sources.
 * @param projectRoot - Absolute project root.
 * @param sources - The check's discovery sources.
 * @returns The sources and the template files, each once.
 */
export function withTemplateSources<
  Source extends { readonly fileName: string; readonly text: string },
>(
  projectRoot: string,
  sources: readonly Source[],
): readonly (Source | { readonly fileName: string; readonly text: string })[] {
  const listed = new Set(sources.map((source) => source.fileName));
  return [
    ...sources,
    ...templateSourceFiles(projectRoot)
      .filter((fileName) => !listed.has(fileName))
      .map((fileName) => ({ fileName, text: readFileSync(join(projectRoot, fileName), "utf8") })),
  ];
}
