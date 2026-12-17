/**
 * Builds the authored sources of a small package project from inline files, for the syntax rules of
 * exported services: each path is relative to a fixed root and parsed as TypeScript; imports are
 * resolved only between the given files, and `#<path>` stands for an alias of `src/<path>`.
 */
import { dirname, resolve } from "node:path";
import ts from "../../packages/cli/src/typescript-parser.ts";
import type { AuthoredSources } from "../../packages/cli/src/compiler/check-probes/authored-sources.ts";
import {
  exportScope,
  type ExportScope,
} from "../../packages/cli/src/compiler/check-probes/export-scope.ts";

/** The root every fixture path is under. */
export const ROOT = "/workspace/package";

/**
 * Parses the given files into a project scope.
 * @param files - Source text by project-relative path.
 * @returns The scope the rules read.
 */
export function packageScope(files: Readonly<Record<string, string>>): ExportScope {
  const parsed = new Map(
    Object.entries(files).map(([path, text]) => {
      const file = `${ROOT}/${path}`;
      return [file, ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)] as const;
    }),
  );
  const authored = new Map(
    [...parsed].map(([file, source]) => [file, { source, imports: importsOf(source, parsed) }]),
  );
  const sources: AuthoredSources = { files: authored, eventFunctions: false };
  return exportScope(sources, ROOT);
}

/** Resolves each relative specifier of a file to one of the given files. */
function importsOf(
  source: ts.SourceFile,
  files: ReadonlyMap<string, ts.SourceFile>,
): Map<string, string> {
  const imports = new Map<string, string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const specifier = statement.moduleSpecifier.text;
    const alias = specifier.startsWith("#") ? `${ROOT}/src/${specifier.slice(1)}` : undefined;
    if (!specifier.startsWith(".") && alias === undefined) continue;
    const base = (alias ?? resolve(dirname(source.fileName), specifier)).replace(/\.js$/u, "");
    const found = [`${base}.ts`, `${base}/index.ts`].find((file) => files.has(file));
    imports.set(specifier, found ?? `${base}.ts`);
  }
  return imports;
}

/**
 * The findings as `<file>:<line> <code>`, for exact comparison.
 * @param diagnostics - Reported diagnostics.
 * @returns One line per finding.
 */
export function at(
  diagnostics: readonly { readonly code: string; readonly file?: string; readonly line?: number }[],
): readonly string[] {
  return diagnostics.map(({ code, file, line }) => `${file}:${line} ${code}`);
}
