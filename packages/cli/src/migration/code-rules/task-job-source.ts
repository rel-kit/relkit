/**
 * Source helpers of rule `task-job`: options read from an object literal, relative imports
 * resolved against the project's sources, property text moved between files, and the imported
 * names a moved property uses.
 */
import { posix } from "node:path";
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import { literalText, propertyName } from "../code-edits.js";

/** Resolves a relative module specifier to a source path, or undefined. */
export function resolveImport(
  from: string,
  specifier: string,
  sources: ReadonlyMap<string, string>,
): string | undefined {
  if (!specifier.startsWith(".")) return undefined;
  const base = posix.join(posix.dirname(from), specifier).replace(/\.[cm]?[jt]sx?$/, "");
  return [".ts", ".tsx", ".js", ".mts", "/index.ts"]
    .map((extension) => base + extension)
    .find((path) => sources.has(path));
}

/**
 * The other file that imports the job or lists it by name, if any.
 * @param jobPath - The job file.
 * @param jobName - The job's `<service>.<exportName>`.
 * @param sources - Every source of the project.
 * @returns That file's path, or undefined.
 */
export function referencedBy(
  jobPath: string,
  jobName: string,
  sources: ReadonlyMap<string, string>,
): string | undefined {
  const name = jobName.replaceAll(".", "\\.");
  // A task and its job share the name, so only a `jobs` list or a `jobs.` path names the job.
  const listed = new RegExp(`\\bjobs\\s*:\\s*\\[[^\\]]*["'\`]${name}["'\`]|\\bjobs\\.${name}\\b`);
  for (const [path, text] of sources) {
    if (path === jobPath || !/\.[cm]?[jt]sx?$/.test(path)) continue;
    if (listed.test(text)) return path;
    for (const match of text.matchAll(/(?:from|import\()\s*["']([^"']+)["']/g))
      if (resolveImport(path, match[1]!, sources) === jobPath) return path;
  }
  return undefined;
}

/** A string option's value: undefined when absent, null when it is not a literal. */
export function literalOption(
  options: ts.ObjectLiteralExpression,
  key: string,
): string | null | undefined {
  const found = property(options, key);
  if (found === undefined) return undefined;
  return ts.isPropertyAssignment(found) ? (literalText(found.initializer) ?? null) : null;
}

/** An option by name. */
export function property(options: ts.ObjectLiteralExpression, key: string) {
  return options.properties.find(
    (entry) =>
      (ts.isPropertyAssignment(entry) || ts.isShorthandPropertyAssignment(entry)) &&
      propertyName(entry.name) === key,
  );
}

/** A property's text with the indentation of its first line taken off every line. */
export function dedent(source: CodeSource, node: ts.Node): string {
  const text = source.getFullText();
  const start = node.getStart(source);
  const indent = /^[ \t]*/.exec(text.slice(text.lastIndexOf("\n", start - 1) + 1))?.[0] ?? "";
  return node
    .getText(source)
    .split("\n")
    .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
    .join("\n");
}

/**
 * Whether an import brings in only the job's task binding (its only allowed non-RelKit import).
 * @param statement - An import of the job file.
 * @param task - The local name the job's `task` option reads, if it reads one.
 * @returns True for `import { <task> } from "…"`.
 */
export function importsOnly(statement: ts.ImportDeclaration, task: string | undefined): boolean {
  const bindings = statement.importClause?.namedBindings;
  return (
    task !== undefined &&
    statement.importClause?.name === undefined &&
    bindings !== undefined &&
    ts.isNamedImports(bindings) &&
    bindings.elements.length === 1 &&
    bindings.elements[0]!.name.text === task
  );
}

/**
 * The first name imported in a file that one of the nodes uses. The moved options are written into
 * the task file, which does not have the job file's imports.
 * @param source - The job file.
 * @param nodes - The options that move.
 * @param ignored - Imported names that do not move with them (the factory and the task binding).
 * @returns The name, or undefined when the options use no imported name.
 */
export function importedNameUsed(
  source: CodeSource,
  nodes: readonly ts.Node[],
  ignored: ReadonlySet<string>,
): string | undefined {
  const imported = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || statement.importClause === undefined) continue;
    const clause = statement.importClause;
    if (clause.name !== undefined) imported.add(clause.name.text);
    const bindings = clause.namedBindings;
    if (bindings !== undefined && ts.isNamespaceImport(bindings)) imported.add(bindings.name.text);
    if (bindings !== undefined && ts.isNamedImports(bindings))
      for (const element of bindings.elements) imported.add(element.name.text);
  }
  for (const name of ignored) imported.delete(name);
  let used: string | undefined;
  const visit = (node: ts.Node): void => {
    if (used !== undefined) return;
    if (ts.isIdentifier(node) && imported.has(node.text) && !isKey(node)) used = node.text;
    else ts.forEachChild(node, visit);
  };
  for (const node of nodes) visit(node);
  return used;
}

/** Whether an identifier is a property key or a member name rather than a reference. */
function isKey(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isPropertyAccessExpression(parent) && parent.name === node)
  );
}
