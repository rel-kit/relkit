/**
 * Removes the development values from a built `export.js` (design D20, Labs): the `dev` entry of the
 * options passed to `exportService` is cut from the compiled text, so no `dev` prop value or `dev`
 * hook implementation ships. The call is found under any local name (`exportService as wrap`,
 * `services.exportService`), and the build refuses what it cannot cut safely: options that are not
 * written inline, a `dev` that is not an inline object, and an import or top-level declaration that
 * only `dev` uses, which would ship the values.
 */
import ts from "../typescript-parser.js";

/** The stripped text, or why the file cannot be stripped. */
export type StrippedExport =
  { readonly ok: true; readonly text: string } | { readonly ok: false; readonly reason: string };

/**
 * Cuts the `dev` property from every `exportService(service, { … })` call of a compiled `export.js`.
 * @param script - The compiled `export.js`.
 * @returns The text without it, or the reason the build stops.
 */
export function withoutDevValues(script: string): StrippedExport {
  const source = ts.createSourceFile("export.js", script, ts.ScriptTarget.Latest, true);
  const names = exportServiceNames(source);
  const cuts: ts.Node[] = [];
  const problems: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && callsExportService(node.expression, names)) {
      const options = node.arguments[1];
      if (options !== undefined && !ts.isObjectLiteralExpression(options))
        problems.push("write the options of exportService inline in export.ts");
      else if (options !== undefined) cuts.push(...devEntries(options, problems));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (problems.length === 0) problems.push(...devOnlyImports(source, cuts));
  if (problems.length > 0) return { ok: false, reason: [...new Set(problems)].join("; ") };
  const spans = cuts
    .map((node) => span(script, node))
    .sort((left, right) => right.start - left.start);
  const text = spans.reduce(
    (current, cut) => `${current.slice(0, cut.start)}${current.slice(cut.end)}`,
    script,
  );

  return { ok: true, text };
}

/** The local names `exportService` is imported under, and the namespaces that hold it. */
function exportServiceNames(source: ts.SourceFile) {
  const direct = new Set<string>();
  const namespaces = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings !== undefined && ts.isNamespaceImport(bindings))
      namespaces.add(bindings.name.text);
    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements)
      if ((element.propertyName ?? element.name).text === "exportService")
        direct.add(element.name.text);
  }

  return { direct, namespaces };
}

/** Whether a callee is `exportService` under one of its local names. */
function callsExportService(
  callee: ts.Expression,
  names: ReturnType<typeof exportServiceNames>,
): boolean {
  if (ts.isIdentifier(callee)) return names.direct.has(callee.text);
  return (
    ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    names.namespaces.has(callee.expression.text) &&
    callee.name.text === "exportService"
  );
}

/** The `dev` entries of inline options; a `dev` that is not an inline object is a problem. */
function devEntries(options: ts.ObjectLiteralExpression, problems: string[]): ts.Node[] {
  const entries: ts.Node[] = [];
  for (const property of options.properties) {
    if (ts.isSpreadAssignment(property))
      problems.push("do not spread the options of exportService");
    const name = property.name;
    if (name === undefined || !(ts.isIdentifier(name) || ts.isStringLiteral(name))) continue;
    if (name.text !== "dev") continue;
    if (!ts.isPropertyAssignment(property) || !ts.isObjectLiteralExpression(property.initializer))
      problems.push("write the dev values of exportService inline in export.ts");
    entries.push(property);
  }

  return entries;
}

/**
 * The top-level imports and declarations that only the cut `dev` entries use; they would ship the
 * values. A name is counted where it is referenced, not where it is a property key or a member name.
 */
function devOnlyImports(source: ts.SourceFile, cuts: readonly ts.Node[]): string[] {
  const outside = new Map<string, number>();
  const inside = new Set<string>();
  const count = (node: ts.Node, dev: boolean): void => {
    if (ts.isIdentifier(node) && isReference(node)) {
      if (dev) inside.add(node.text);
      else outside.set(node.text, (outside.get(node.text) ?? 0) + 1);
    }
    ts.forEachChild(node, (child) => count(child, dev || cuts.includes(child)));
  };
  count(source, false);

  return source.statements
    .flatMap(declaredNames)
    .filter((name) => inside.has(name) && (outside.get(name) ?? 0) === 0)
    .map((name) => `${name} is used only by dev; write dev values inline in export.ts`);
}

/** Whether an identifier refers to a binding, rather than naming a property, member or declaration. */
function isReference(node: ts.Identifier): boolean {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
  if (ts.isPropertyAssignment(parent) && parent.name === node) return false;
  if (ts.isImportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent))
    return false;
  if ((ts.isParameter(parent) || ts.isBindingElement(parent)) && parent.name === node) return false;
  if (ts.isBindingElement(parent) && parent.propertyName === node) return false;
  if (
    (ts.isVariableDeclaration(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isClassDeclaration(parent)) &&
    parent.name === node
  )
    return false;

  return true;
}

/** The names a top-level statement binds: imports, variables, functions and classes. */
function declaredNames(statement: ts.Statement): string[] {
  if (ts.isImportDeclaration(statement))
    return statement.importClause === undefined ? [] : importedNames(statement.importClause);
  if (ts.isVariableStatement(statement))
    return statement.declarationList.declarations
      .map((declaration) => declaration.name)
      .filter(ts.isIdentifier)
      .map((name) => name.text);
  if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name)
    return [statement.name.text];

  return [];
}

/** The local names an import clause binds. */
function importedNames(clause: ts.ImportClause): string[] {
  const names = clause.name === undefined ? [] : [clause.name.text];
  const bindings = clause.namedBindings;
  if (bindings !== undefined && ts.isNamespaceImport(bindings)) names.push(bindings.name.text);
  if (bindings !== undefined && ts.isNamedImports(bindings))
    names.push(...bindings.elements.map((element) => element.name.text));

  return names;
}

/** The text of a property with its leading space and its trailing comma. */
function span(script: string, property: ts.Node): { readonly start: number; readonly end: number } {
  const start = property.getFullStart();
  const end = property.getEnd();
  const comma = /^\s*,/u.exec(script.slice(end));

  return { start, end: comma === null ? end : end + comma[0].length };
}
