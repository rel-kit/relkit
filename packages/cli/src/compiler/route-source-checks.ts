import ts from "../typescript-parser.js";

export const ROUTE_MODULE_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "ALL",
]);

export interface RouteSourceFinding {
  readonly node: ts.Node;
  readonly message: string;
  /** A corrected form, when it differs from the `defineServiceRoutes` export. */
  readonly suggestion?: string;
}

/** The factories whose result is a route map, keyed by the local names a module imports them as. */
const MAP_FACTORIES = new Set(["defineServiceRoutes", "defineRoutes"]);

export function isRouteModule(file: string): boolean {
  const route = /(?:^|\/)(src\/routes\/(?:.*\/)?route\.ts)$/.exec(file.replaceAll("\\", "/"))?.[1];
  return route !== undefined && !/\/__(?:tests|fixtures)__\//.test(route);
}

/** Pure source rules shared by normalization and the TypeScript editor plugin. */
export function routeSourceFindings(
  source: ts.SourceFile,
  typescript: typeof ts = ts,
): readonly RouteSourceFinding[] {
  if (!isRouteModule(source.fileName)) return [];
  const functions = new Map<string, string>();
  const namespaces = new Set<string>();
  for (const statement of source.statements) {
    if (
      !typescript.isImportDeclaration(statement) ||
      !typescript.isStringLiteral(statement.moduleSpecifier)
    )
      continue;
    if (!["relkit/routes", "relkit"].includes(statement.moduleSpecifier.text)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings && typescript.isNamespaceImport(bindings)) namespaces.add(bindings.name.text);
    if (bindings && typescript.isNamedImports(bindings)) {
      for (const entry of bindings.elements) {
        const imported = (entry.propertyName ?? entry.name).text;
        if (MAP_FACTORIES.has(imported)) functions.set(entry.name.text, imported);
      }
    }
  }
  const findings: RouteSourceFinding[] = [];
  for (const statement of source.statements) {
    if (!typescript.isVariableStatement(statement)) continue;
    const exported = statement.modifiers?.some(
      (modifier) => modifier.kind === typescript.SyntaxKind.ExportKeyword,
    );
    for (const declaration of statement.declarationList.declarations) {
      let initializer = declaration.initializer;
      while (
        initializer &&
        (typescript.isParenthesizedExpression(initializer) ||
          typescript.isSatisfiesExpression(initializer) ||
          typescript.isAsExpression(initializer))
      ) {
        initializer = initializer.expression;
      }
      if (!initializer || !typescript.isCallExpression(initializer)) continue;
      const callee = initializer.expression;
      const factory = mapFactoryOf(callee, functions, namespaces, typescript);
      if (factory === undefined) continue;
      if (factory === "defineRoutes") {
        if (
          exported &&
          typescript.isIdentifier(declaration.name) &&
          declaration.name.text === "routes"
        )
          continue;
        findings.push({
          node: declaration.name,
          message:
            "defineRoutes returns a method table. Export it from the route module as `export const routes = defineRoutes(...)`.",
          suggestion: "Write `export const routes = defineRoutes({ GET: ... })`.",
        });
        continue;
      }
      const named =
        exported && typescript.isIdentifier(declaration.name) && declaration.name.text === "routes";
      if (named) continue;
      if (!exported || !typescript.isObjectBindingPattern(declaration.name)) {
        findings.push({
          node: declaration.name,
          message:
            "defineServiceRoutes returns a method table. Export it from the route module as `export const routes = defineServiceRoutes(...)`.",
        });
        continue;
      }
      for (const element of declaration.name.elements) {
        const property = element.propertyName ?? element.name;
        if (
          element.dotDotDotToken ||
          !typescript.isIdentifier(property) ||
          !typescript.isIdentifier(element.name) ||
          property.text !== element.name.text ||
          property.text === "ALL" ||
          !ROUTE_MODULE_METHODS.has(property.text)
        ) {
          findings.push({
            node: element,
            message: "Service route exports cannot use aliases, rest bindings, or invalid methods.",
          });
        }
      }
    }
  }
  findings.push(...mixedRouteForms(source, typescript));
  return findings;
}

/**
 * The route-map factory a call's callee names: an imported local or `<namespace>.<factory>`.
 * @param callee - The call's callee.
 * @param functions - Local names of the imported map factories, to the factory each names.
 * @param namespaces - Local names of namespace imports of RelKit.
 * @param typescript - The TypeScript module the caller uses.
 * @returns `defineRoutes`, `defineServiceRoutes`, or undefined for any other callee.
 */
function mapFactoryOf(
  callee: ts.Expression,
  functions: ReadonlyMap<string, string>,
  namespaces: ReadonlySet<string>,
  typescript: typeof ts,
): string | undefined {
  if (typescript.isIdentifier(callee)) return functions.get(callee.text);
  if (!typescript.isPropertyAccessExpression(callee) || !typescript.isIdentifier(callee.expression))
    return undefined;
  if (!namespaces.has(callee.expression.text) || !MAP_FACTORIES.has(callee.name.text))
    return undefined;
  return callee.name.text;
}

/**
 * Reports each HTTP method a route module exports by name beside its `routes` map: a file has one
 * form or the other (design D8).
 * @param source - Parsed route module.
 * @param typescript - The TypeScript module the caller uses.
 * @returns One finding per named method, empty when the module has no `routes` export.
 */
function mixedRouteForms(source: ts.SourceFile, typescript: typeof ts): RouteSourceFinding[] {
  const named: { readonly name: string; readonly node: ts.Node }[] = [];
  let routes = false;
  const add = (name: string, node: ts.Node) => {
    if (name === "routes") routes = true;
    else if (ROUTE_MODULE_METHODS.has(name)) named.push({ name, node });
  };
  for (const statement of source.statements) {
    if (typescript.isExportDeclaration(statement) && !statement.isTypeOnly) {
      const clause = statement.exportClause;
      if (clause !== undefined && typescript.isNamedExports(clause))
        for (const element of clause.elements)
          if (!element.isTypeOnly) add(element.name.text, element);
    }
    if (
      !typescript.isVariableStatement(statement) ||
      !statement.modifiers?.some(
        (modifier) => modifier.kind === typescript.SyntaxKind.ExportKeyword,
      )
    )
      continue;
    for (const declaration of statement.declarationList.declarations)
      if (typescript.isIdentifier(declaration.name)) add(declaration.name.text, declaration.name);
      else
        for (const element of declaration.name.elements)
          if (typescript.isBindingElement(element) && typescript.isIdentifier(element.name))
            add(element.name.text, element);
  }
  if (!routes) return [];
  return named.map(({ name, node }) => ({
    node,
    message: `This route module exports \`routes\` and also ${name}. Use one form: put ${name} in the \`routes\` map, or export each method by name.`,
    suggestion: `Move ${name} into \`export const routes = defineRoutes({ ... })\`.`,
  }));
}
