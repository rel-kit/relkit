/**
 * Writes `template-checks.ts` for a check, and names the descriptor and the template in the type
 * errors the compiler reports in it. The file is written whenever the project's `tsconfig.json`
 * lists it, empty when no email or PDF is left, so the listed file always exists.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { Effect } from "effect";
import {
  generateTemplateChecks,
  readTemplateTsconfig,
  TEMPLATE_CHECKS_FILE,
  templateCheckAt,
  type CheckedDescriptor,
} from "../compiler/index.js";
import { cliTry } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { CliCompiler } from "../services/compiler.service.js";

/** The descriptor fields the generator reads. */
type Descriptors = readonly CheckedDescriptor[];

/**
 * Writes the checks when `tsconfig.json` lists them.
 * @param descriptors - Normalized descriptors of the application.
 * @param projectRoot - Absolute project root.
 * @param generatedDirectory - Project-relative directory of generated files.
 * @returns A lazy content-aware write requiring only compiler authority.
 */
export const writeTemplateChecksEffect = Effect.fn("Project.writeTemplateChecks")(
  function* (descriptors: Descriptors, projectRoot: string, generatedDirectory: string) {
    const config = yield* cliTry("project.templateTsconfig", () =>
      readTemplateTsconfig(projectRoot, generatedDirectory),
    );
    if (config?.listsChecks !== true) return;
    const compiler = yield* CliCompiler;
    const source = yield* cliTry("project.writeTemplateChecks", () =>
      generateTemplateChecks(descriptors, projectRoot, generatedDirectory),
    );
    yield* compiler.writeChanged(
      join(projectRoot, generatedDirectory, TEMPLATE_CHECKS_FILE),
      source,
    );
  },
  (effect, _descriptors: Descriptors, _projectRoot: string, _generatedDirectory: string) =>
    observeCli("project.writeTemplateChecks", effect),
);

/**
 * Names the descriptor and the template in each type error of `template-checks.ts`.
 * @param diagnostics - Type diagnostics of the check.
 * @param projectRoot - Absolute project root.
 * @returns The same diagnostics, those in the checks file located at the template.
 */
export function templateTypeDiagnostics(
  diagnostics: readonly Diagnostic[],
  projectRoot: string,
): readonly Diagnostic[] {
  const sources = new Map<string, string | undefined>();
  return diagnostics.map((diagnostic) => {
    const file = diagnostic.file;
    if (
      file === undefined ||
      diagnostic.line === undefined ||
      !file.endsWith(`/${TEMPLATE_CHECKS_FILE}`)
    )
      return diagnostic;
    if (!sources.has(file)) sources.set(file, read(resolve(projectRoot, file)));
    const source = sources.get(file);
    const entry = source === undefined ? undefined : templateCheckAt(source, diagnostic.line);
    if (entry === undefined) return diagnostic;
    const kind = entry.kind === "email" ? "email" : "PDF";
    return createDiagnostic(
      {
        code: diagnostic.code,
        severity: diagnostic.severity,
        message: `The template ${entry.template} does not accept the input of the ${kind} "${entry.id}" (${entry.descriptor}). ${diagnostic.message}`,
        descriptorId: entry.id,
        location: { file: entry.template, line: 1, column: 1 },
        related: [
          { file: entry.descriptor, line: 1, column: 1 },
          { file, line: diagnostic.line, column: diagnostic.column ?? 1 },
        ],
        suggestion: `Make the template's props accept the input of "${entry.id}", or add the missing fields to the input.`,
        ...(diagnostic.found === undefined ? {} : { found: diagnostic.found }),
        ...(diagnostic.expected === undefined ? {} : { expected: diagnostic.expected }),
        ...(diagnostic.owner === undefined ? {} : { owner: diagnostic.owner }),
        ...(diagnostic.causes === undefined ? {} : { causes: diagnostic.causes }),
      },
      { projectRoot },
    );
  });
}

/** Reads a file, or nothing when it is gone. */
function read(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}
