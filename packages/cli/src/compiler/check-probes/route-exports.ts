/** Reads the names a route module exports, and the node each is reported at, from its syntax. */
import ts from "../../typescript-parser.js";

/** Exports of one module. */
export interface RouteExports {
  /** Names written in the module, possibly of types, with their first declaration. */
  readonly names: readonly { readonly name: string; readonly node: ts.Node }[];
  /** True when `export *` or `export =` adds names that are not written in the module. */
  readonly star: boolean;
  /** True when the default export or `routes` is a `defineServiceRoutes(...)` or `defineRoutes(...)` call. */
  readonly serviceRouteMap: boolean;
}

/**
 * Reads a module's exports.
 * @param source - Parsed module.
 * @returns Its exports, or undefined when the file has no import or export and is a script.
 */
export function routeExports(source: ts.SourceFile): RouteExports | undefined {
  if (!ts.isExternalModule(source)) return undefined;
  const names = new Map<string, ts.Node>();
  let star = false;
  let serviceRouteMap = false;
  const add = (name: string, node: ts.Node) => {
    if (!names.has(name)) names.set(name, node);
  };
  for (const statement of source.statements) {
    if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) continue;
      const clause = statement.exportClause;
      if (clause === undefined) star = true;
      else if (ts.isNamespaceExport(clause)) add(clause.name.text, clause);
      else
        for (const element of clause.elements)
          if (!element.isTypeOnly) add(element.name.text, element);
    } else if (ts.isExportAssignment(statement)) {
      if (statement.isExportEquals === true) star = true;
      else {
        add("default", statement);
        serviceRouteMap = isServiceRouteMap(statement.expression);
      }
    } else if (hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      if (ts.isVariableStatement(statement))
        for (const declaration of statement.declarationList.declarations) {
          bindings(declaration, add);
          if (
            ts.isIdentifier(declaration.name) &&
            declaration.name.text === "routes" &&
            declaration.initializer !== undefined
          )
            serviceRouteMap = isServiceRouteMap(declaration.initializer);
        }
      else if (hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) add("default", statement);
      else if (isNamed(statement) && statement.name !== undefined)
        add(statement.name.text, statement);
    }
  }
  return {
    names: [...names].map(([name, node]) => ({ name, node })),
    star,
    serviceRouteMap,
  };
}

/** Adds the names a variable declaration or binding element declares. */
function bindings(
  declaration: ts.VariableDeclaration | ts.BindingElement,
  add: (name: string, node: ts.Node) => void,
): void {
  if (ts.isIdentifier(declaration.name)) add(declaration.name.text, declaration);
  else
    for (const element of declaration.name.elements)
      if (ts.isBindingElement(element)) bindings(element, add);
}

/** Declarations that can be exported by name; their type-only merges are not values. */
function isNamed(
  node: ts.Statement,
): node is ts.Statement & { readonly name?: ts.Identifier | ts.StringLiteral } {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isClassDeclaration(node) ||
    ts.isEnumDeclaration(node) ||
    ts.isModuleDeclaration(node) ||
    ts.isImportEqualsDeclaration(node) ||
    ts.isInterfaceDeclaration(node) ||
    ts.isTypeAliasDeclaration(node)
  );
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node)?.some((modifier) => modifier.kind === kind) ?? false)
  );
}

function isServiceRouteMap(expression: ts.Expression): boolean {
  if (!ts.isCallExpression(expression)) return false;
  const callee = expression.expression;
  const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : callee.getText();
  return name === "defineServiceRoutes" || name === "defineRoutes";
}
