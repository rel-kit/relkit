/**
 * Whether a file under `src/routes` has exactly the shape an import command writes for one service
 * (design D23, Labs), read by syntax without loading it. `relkit remove service` deletes only such
 * files: a middleware file whose one export is `defineMiddleware(<path>, "<service>.<word>")`, or a
 * route file whose one export is `defineRoutes({...})` with each method naming a function of the
 * service, as a string or `{ target, ...literal options }` with no handler. Comments are ignored.
 */
import ts from "../typescript-parser.js";

/** A `<service>.<word>` name. */
const NAME = /^[a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9]*$/u;

/**
 * Whether a file is a mount the import commands write for one service.
 * @param text - The file's text.
 * @param service - The service's camelCase name, such as `payments`.
 * @returns True only for the written middleware or route shape naming that service alone.
 * @experimental
 */
export function isOwnMountFile(text: string, service: string): boolean {
  const file = ts.createSourceFile("mount.ts", text, ts.ScriptTarget.Latest, true);
  const exports = file.statements.filter((statement) => !isRoutesImport(statement));
  const statement = exports[0];
  if (exports.length !== 1 || statement === undefined || !ts.isVariableStatement(statement))
    return false;
  const declaration = statement.declarationList.declarations[0];
  const call = declaration?.initializer;
  if (
    statement.declarationList.declarations.length !== 1 ||
    call === undefined ||
    !ts.isCallExpression(call) ||
    !ts.isIdentifier(call.expression)
  )
    return false;
  const [first, second] = call.arguments;
  if (call.expression.text === "defineMiddleware")
    return (
      call.arguments.length === 2 &&
      first !== undefined &&
      ts.isStringLiteral(first) &&
      names(second, service)
    );
  return (
    call.expression.text === "defineRoutes" &&
    call.arguments.length === 1 &&
    first !== undefined &&
    ts.isObjectLiteralExpression(first) &&
    first.properties.length > 0 &&
    first.properties.every(
      (method) => ts.isPropertyAssignment(method) && isRouteValue(method.initializer, service),
    )
  );
}

/** An `import { ... } from "relkit/routes"`. */
function isRoutesImport(statement: ts.Statement): boolean {
  return (
    ts.isImportDeclaration(statement) &&
    ts.isStringLiteral(statement.moduleSpecifier) &&
    statement.moduleSpecifier.text === "relkit/routes"
  );
}

/** A string literal naming one of the service's members. */
function names(node: ts.Node | undefined, service: string): boolean {
  return (
    node !== undefined &&
    ts.isStringLiteral(node) &&
    NAME.test(node.text) &&
    node.text.startsWith(`${service}.`)
  );
}

/** A method's value: the name, or `{ target: name, ...literal options }` without a handler. */
function isRouteValue(node: ts.Expression, service: string): boolean {
  if (names(node, service)) return true;
  if (!ts.isObjectLiteralExpression(node)) return false;
  const keys = node.properties.map((property) =>
    property.name !== undefined &&
    (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
      ? property.name.text
      : undefined,
  );
  return (
    keys.includes("target") &&
    !keys.includes("handler") &&
    node.properties.every(
      (property, index) =>
        ts.isPropertyAssignment(property) &&
        keys[index] !== undefined &&
        (keys[index] === "target"
          ? names(property.initializer, service)
          : isLiteral(property.initializer)),
    )
  );
}

/** A literal value: a string, number, boolean, null, or an array or object of them. */
function isLiteral(node: ts.Expression): boolean {
  if (
    ts.isStringLiteral(node) ||
    ts.isNumericLiteral(node) ||
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword
  )
    return true;
  if (ts.isPrefixUnaryExpression(node)) return ts.isNumericLiteral(node.operand);
  if (ts.isArrayLiteralExpression(node)) return node.elements.every(isLiteral);
  return (
    ts.isObjectLiteralExpression(node) &&
    node.properties.every(
      (property) => ts.isPropertyAssignment(property) && isLiteral(property.initializer),
    )
  );
}
