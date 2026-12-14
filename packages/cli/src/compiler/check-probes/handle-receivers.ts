/**
 * Which expressions of a file are the RelKit handle, read from syntax: a call of `getRelkit` or
 * `createRelkit` imported from `relkit` (awaited or not), `.as(...)` on the handle, and a variable
 * initialised from either. `RELKIT_DEPRECATED_HANDLE_KEYS` and rule `handle-paths` read keys only on
 * these receivers, so `lru.cache["config.json"]` or a context's `cache` map is never taken for the
 * handle. Bindings are matched by name in source order, without scopes; a shadowing name counts.
 */
import ts from "../../typescript-parser.js";

const FACTORIES: ReadonlySet<string> = new Set(["getRelkit", "createRelkit"]);

/** The local names that make or hold the handle in one file. */
export interface HandleReceivers {
  /** Local names of `getRelkit` and `createRelkit` imported from `relkit` or a subpath. */
  readonly factories: ReadonlySet<string>;
  /** Variables initialised from the handle. */
  readonly bindings: ReadonlySet<string>;
}

/**
 * Reads the handle's factories and bindings of one file.
 * @param source - Parsed file.
 * @returns Its receivers; both sets are empty when the file does not import a factory.
 */
export function handleReceivers(source: ts.SourceFile): HandleReceivers {
  const factories = factoryLocals(source);
  const bindings = new Set<string>();
  const receivers = { factories, bindings };
  if (factories.size === 0) return receivers;
  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer !== undefined &&
      isHandleExpression(node.initializer, receivers)
    )
      bindings.add(node.name.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return receivers;
}

/**
 * Tells whether an expression is the handle.
 * @param node - Receiver expression, such as `relkit` in `relkit.cache`.
 * @param receivers - The file's receivers.
 * @returns True for a factory call, `.as(...)` on the handle, or a binding of it.
 */
export function isHandleExpression(node: ts.Expression, receivers: HandleReceivers): boolean {
  const inner = unwrap(node);
  if (ts.isIdentifier(inner)) return receivers.bindings.has(inner.text);
  if (!ts.isCallExpression(inner)) return false;
  const callee = unwrap(inner.expression);
  if (ts.isIdentifier(callee)) return receivers.factories.has(callee.text);
  return (
    ts.isPropertyAccessExpression(callee) &&
    callee.name.text === "as" &&
    isHandleExpression(callee.expression, receivers)
  );
}

/** Strips parentheses, `await`, `!` and type assertions around an expression. */
function unwrap(node: ts.Expression): ts.Expression {
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAwaitExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node)
  )
    return unwrap(node.expression);
  return node;
}

/** Local names of the handle's factories imported from `relkit` or one of its subpaths. */
function factoryLocals(source: ts.SourceFile): Set<string> {
  const locals = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const module = statement.moduleSpecifier.text;
    if (module !== "relkit" && !module.startsWith("relkit/")) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements)
      if (FACTORIES.has((element.propertyName ?? element.name).text)) locals.add(element.name.text);
  }
  return locals;
}
