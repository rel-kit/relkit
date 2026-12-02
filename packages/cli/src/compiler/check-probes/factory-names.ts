/** Resolves the authoring factory a call names, across imports and re-exports, from syntax. */
import ts from "../../typescript-parser.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";

/**
 * Reads the name of the symbol a callee refers to.
 * @param callee - Called expression.
 * @param authored - Source that holds the call.
 * @param sources - Every authored source, for re-exports.
 * @returns The exported name behind an import alias, or the callee's own name or text.
 */
export function calledFactory(
  callee: ts.Expression,
  authored: AuthoredSource,
  sources: AuthoredSources,
): string {
  if (ts.isPropertyAccessExpression(callee)) {
    const namespace = ts.isIdentifier(callee.expression)
      ? importOf(callee.expression, authored)
      : undefined;
    return namespace?.name === "*"
      ? exportedName(namespace.file, callee.name.text, sources, new Set())
      : callee.name.text;
  }
  if (!ts.isIdentifier(callee)) return callee.getText();
  const imported = importOf(callee, authored);
  if (imported === undefined || imported.name === "*") return callee.text;
  return exportedName(imported.file, imported.name, sources, new Set());
}

/** Finds the import a name refers to, unless a nearer declaration shadows it. */
function importOf(
  identifier: ts.Identifier,
  { source, imports }: AuthoredSource,
): { readonly file: string | undefined; readonly name: string } | undefined {
  if (isShadowed(identifier)) return undefined;
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.importClause === undefined
    )
      continue;
    const file = imports.get(statement.moduleSpecifier.text);
    const { name, namedBindings } = statement.importClause;
    if (name?.text === identifier.text) return { file, name: "default" };
    if (namedBindings === undefined) continue;
    if (ts.isNamespaceImport(namedBindings)) {
      if (namedBindings.name.text === identifier.text) return { file, name: "*" };
      continue;
    }
    for (const element of namedBindings.elements)
      if (element.name.text === identifier.text)
        return { file, name: (element.propertyName ?? element.name).text };
  }
  return undefined;
}

/** Follows an exported name through the project's re-exports; packages keep the name. */
function exportedName(
  file: string | undefined,
  name: string,
  sources: AuthoredSources,
  visited: Set<string>,
): string {
  const authored = file === undefined ? undefined : sources.files.get(file);
  if (authored === undefined || visited.has(`${file}\0${name}`)) return name;
  visited.add(`${file}\0${name}`);
  for (const statement of authored.source.statements) {
    if (!ts.isExportDeclaration(statement) || statement.exportClause === undefined) continue;
    if (!ts.isNamedExports(statement.exportClause)) continue;
    for (const element of statement.exportClause.elements) {
      if (element.name.text !== name) continue;
      const local = (element.propertyName ?? element.name).text;
      const specifier = statement.moduleSpecifier;
      if (specifier !== undefined && ts.isStringLiteral(specifier))
        return exportedName(authored.imports.get(specifier.text), local, sources, visited);
      const imported = importOf((element.propertyName as ts.Identifier) ?? element.name, authored);
      return imported === undefined || imported.name === "*"
        ? local
        : exportedName(imported.file, imported.name, sources, visited);
    }
  }
  return name;
}

/** True when an enclosing function or block declares the name. */
function isShadowed(identifier: ts.Identifier): boolean {
  const declares = (name: ts.BindingName): boolean =>
    ts.isIdentifier(name)
      ? name.text === identifier.text
      : name.elements.some((element) => ts.isBindingElement(element) && declares(element.name));
  for (let node: ts.Node = identifier.parent; !ts.isSourceFile(node); node = node.parent) {
    if (ts.isFunctionLike(node) && node.parameters.some(({ name }) => declares(name))) return true;
    if (!ts.isBlock(node)) continue;
    for (const statement of node.statements) {
      if (
        ts.isVariableStatement(statement) &&
        statement.declarationList.declarations.some(({ name }) => declares(name))
      )
        return true;
      if (
        (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
        statement.name?.text === identifier.text
      )
        return true;
    }
  }
  return false;
}
