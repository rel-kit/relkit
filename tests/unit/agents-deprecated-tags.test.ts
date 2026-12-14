/**
 * The `@deprecated` tags of the per-file agent shims (design D20). TypeScript marks a re-exported
 * name deprecated only when the tag sits on its export specifier, so every specifier of every shim
 * carries one, and an importer of the built `dist/agents/deprecated/agent-telemetry.d.ts` gets the
 * "is deprecated" suggestion from the TypeScript 5.9 language service. Run `tsc -b` in
 * `packages/relkit` first.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as ts from "relkit-typescript";

const relkit = resolve(import.meta.dir, "../../packages/relkit");
const shims = resolve(relkit, "src/agents/deprecated");
const TAG = "@deprecated Import from `relkit/agents/adapter`.";

/** The 5.9 codes for "'{0}' is deprecated." and "The signature … is deprecated." on an import. */
const DEPRECATED_CODES = new Set([6385, 6387]);

/**
 * Lists every export specifier of one shim with whether its own JSDoc holds the tag.
 * @param file - Shim source path.
 * @returns Name and tag presence per specifier.
 */
function specifierTags(file: string): readonly { name: string; tagged: boolean }[] {
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  return source.statements.filter(ts.isExportDeclaration).flatMap((declaration) => {
    const clause = declaration.exportClause;
    if (clause === undefined || !ts.isNamedExports(clause)) return [];
    return clause.elements.map((element) => ({
      name: element.name.text,
      tagged: ts.getJSDocTags(element).some((tag) => tag.getText().includes(TAG.slice(1))),
    }));
  });
}

/**
 * Asks a language service for the suggestions of one in-memory file.
 * @param text - Source of the importing file.
 * @returns The file's suggestion diagnostics.
 */
function suggestions(text: string): readonly ts.Diagnostic[] {
  const file = resolve(relkit, "deprecated-importer.ts");
  const options: ts.CompilerOptions = {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ES2022,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  };
  const host: ts.LanguageServiceHost = {
    getCompilationSettings: () => options,
    getScriptFileNames: () => [file],
    getScriptVersion: () => "1",
    getScriptSnapshot: (name) => {
      const content = name === file ? text : ts.sys.readFile(name);
      return content === undefined ? undefined : ts.ScriptSnapshot.fromString(content);
    },
    getCurrentDirectory: () => relkit,
    getDefaultLibFileName: (compiler) => ts.getDefaultLibFilePath(compiler),
    fileExists: (name) => name === file || ts.sys.fileExists(name),
    readFile: (name) => (name === file ? text : ts.sys.readFile(name)),
    readDirectory: ts.sys.readDirectory,
    directoryExists: ts.sys.directoryExists,
    getDirectories: ts.sys.getDirectories,
  };
  const service = ts.createLanguageService(host);
  try {
    return service.getSuggestionDiagnostics(file);
  } finally {
    service.dispose();
  }
}

describe("deprecated agent shims", () => {
  test("every export specifier of every shim carries the tag", () => {
    const files = readdirSync(shims).filter((name) => name.endsWith(".ts"));
    expect(files.length).toBe(16);
    for (const name of files) {
      const specifiers = specifierTags(resolve(shims, name));
      expect(specifiers.length, name).toBeGreaterThan(0);
      for (const specifier of specifiers)
        expect(specifier.tagged, `${name} ${specifier.name}`).toBe(true);
    }
  });

  test("an import from the built shim is reported as deprecated", () => {
    const text = [
      'import { observeAgent } from "./dist/agents/deprecated/agent-telemetry.js";',
      'import type { AgentOperation } from "./dist/agents/deprecated/agent-telemetry.js";',
      "export const uses = [observeAgent] as const;",
      "export type Operation = AgentOperation;",
    ].join("\n");
    const found = suggestions(text).filter((diagnostic) => DEPRECATED_CODES.has(diagnostic.code));
    const names = found.map((diagnostic) =>
      text.slice(diagnostic.start!, diagnostic.start! + diagnostic.length!),
    );
    expect(names).toContain("observeAgent");
    expect(names).toContain("AgentOperation");
  });
});
