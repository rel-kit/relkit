/**
 * An authoring option removed in 1.0.0 is a type error in the editor and is no longer suggested:
 * `logging` of `defineTask`, deprecated since 0.9.2. Measured with TypeScript 5.9's language
 * service.
 */
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "bun:test";
import type TypeScript from "typescript";

const root = resolve(import.meta.dir, "../..");
const ts = createRequire(join(root, "apps/docs/package.json"))("typescript") as typeof TypeScript;
const project = join(import.meta.dir, "tsconfig.json");
const file = join(import.meta.dir, "fixture/removed-option.task.ts");
const text = `import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export default defineTask({
  id: "orders.archive",
  version: "1",
  input: s.object({}),
  output: s.object({ done: s.boolean() }),
  logging: { level: "info", redact: ["input.token"] },
  handler: async () => ({ done: true }),
});

export const other = defineTask({
  id: "orders.purge",
  version: "1",
  input: s.object({}),
  output: s.object({ done: s.boolean() }),
  /*options*/
  handler: async () => ({ done: true }),
});
`;

test("logging of defineTask is a type error and is not suggested", () => {
  expect(ts.version.startsWith("5.")).toBe(true);
  const parsed = ts.getParsedCommandLineOfConfigFile(
    project,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => undefined },
  )!;
  const service = ts.createLanguageService({
    getScriptFileNames: () => [...parsed.fileNames, file],
    getScriptVersion: () => "0",
    getScriptSnapshot: (name) => {
      const content = name === file ? text : ts.sys.readFile(name);
      return content === undefined ? undefined : ts.ScriptSnapshot.fromString(content);
    },
    getCurrentDirectory: () => dirname(project),
    getCompilationSettings: () => parsed.options,
    getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
    fileExists: (name) => name === file || ts.sys.fileExists(name),
    readFile: (name) => (name === file ? text : ts.sys.readFile(name)),
    readDirectory: ts.sys.readDirectory,
    directoryExists: ts.sys.directoryExists,
    getDirectories: ts.sys.getDirectories,
    ...(ts.sys.realpath === undefined ? {} : { realpath: ts.sys.realpath }),
  });
  const message = (diagnostic: TypeScript.Diagnostic) =>
    ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n");
  const errors = service.getSemanticDiagnostics(file).map(message);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("logging");
  const entries =
    service.getCompletionsAtPosition(file, text.indexOf("/*options*/"), {})?.entries ?? [];
  const names = entries.map((entry) => entry.name);
  expect(names).toContain("maxDuration");
  expect(names).not.toContain("logging");
}, 120_000);
