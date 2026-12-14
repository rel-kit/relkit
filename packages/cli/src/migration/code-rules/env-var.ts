/**
 * Rule `env-var`: the configuration's variable builder is `envVar` (design D14). An import of `env`
 * from `relkit/config` or `relkit` becomes `envVar`, and an `env as binding` alias is removed: the
 * binding's uses are renamed to `envVar`. When the file already uses the name `envVar` for something
 * else, another binding shares the alias's name, or a local `export { env }` names the binding, the
 * import becomes `envVar as binding` so no other binding or export changes. Re-exports and type-only
 * imports are left alone.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { applyTextEdits, walk, type TextEdit } from "../code-edits.js";
import { namedImports, renameReferences } from "../code-imports.js";
import type { CodeRule } from "../code-migration.types.js";

const MODULES = new Set(["relkit", "relkit/config"]);

export const envVarRule: CodeRule = {
  id: "env-var",
  summary: "Import the configuration's variable builder as envVar instead of env",
  guide: "env-var",
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file) => {
    if (!/\benv\b/.test(file.text)) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const edits: TextEdit[] = [];
    for (const entry of namedImports(source, (module) => MODULES.has(module))) {
      if (entry.imported !== "env" || entry.declaration.importClause?.isTypeOnly) continue;
      const prefix = entry.specifier.isTypeOnly ? "type " : "";
      const replace = (text: string) =>
        edits.push({
          start: entry.specifier.getStart(source),
          end: entry.specifier.getEnd(),
          text: `${prefix}${text}`,
        });
      if (entry.local === "envVar") {
        replace("envVar");
        continue;
      }
      // Renaming is by name, not by scope: keep the local binding when the rename could capture
      // or shadow another one.
      if (
        usesName(source, "envVar") ||
        declaresAgain(source, entry.local) ||
        exportsLocally(source, entry.local)
      ) {
        replace(`envVar as ${entry.local}`);
        continue;
      }
      replace("envVar");
      edits.push(...renameReferences(source, entry.local, "envVar"));
    }
    return { text: applyTextEdits(file.text, edits), findings: [] };
  },
};

/**
 * Tells whether any identifier in the file already uses a name.
 * @param source - Parsed file.
 * @param name - Candidate binding name.
 * @returns True when the name is taken anywhere in the file.
 */
function usesName(source: CodeSource, name: string): boolean {
  let found = false;
  walk(source, (node) => {
    if (ts.isIdentifier(node) && node.text === name) found = true;
  });
  return found;
}

/**
 * Tells whether a name is declared again besides its import, such as a parameter that shadows it.
 * @param source - Parsed file.
 * @param name - The import's local binding.
 * @returns True when another declaration holds the name.
 */
function declaresAgain(source: CodeSource, name: string): boolean {
  let found = false;
  walk(source, (node) => {
    if (ts.isImportSpecifier(node) || !ts.isIdentifier(node) || node.text !== name) return;
    const parent = node.parent;
    const declaration =
      ts.isVariableDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isBindingElement(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isClassDeclaration(parent);
    if (declaration && (parent as ts.NamedDeclaration).name === node) found = true;
  });
  return found;
}

/**
 * Tells whether a local export clause, such as `export { env }`, names a binding.
 * @param source - Parsed file.
 * @param name - The import's local binding.
 * @returns True when an export without a module specifier exports the binding.
 */
function exportsLocally(source: CodeSource, name: string): boolean {
  return source.statements.some(
    (statement) =>
      ts.isExportDeclaration(statement) &&
      statement.moduleSpecifier === undefined &&
      statement.exportClause !== undefined &&
      ts.isNamedExports(statement.exportClause) &&
      statement.exportClause.elements.some(
        (element) => (element.propertyName ?? element.name).text === name,
      ),
  );
}
