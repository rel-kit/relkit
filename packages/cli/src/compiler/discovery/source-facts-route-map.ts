import ts from "../../typescript-parser.js";
import { propertyName } from "./source-facts-syntax.js";
import type { ExportFact, FactoryBindingFact, FactoryIdPresence } from "./source-facts.types.js";

const MAP_METHODS: ReadonlySet<string> = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

/**
 * Lists the route exports a route map provides, one per method key, so each method gets the same
 * identity evidence as a destructured export. A `defineServiceRoutes(service, map)` entry never
 * declares an `id`; a `defineRoutes(map)` entry may, and its key may also be `ALL`.
 * @param expression - The map's call expression.
 * @param factory - The factory evidence found for that expression.
 * @param sourceFile - Source that holds the expression.
 * @returns Method names paired with their export evidence.
 */
export function serviceRouteMapExports(
  expression: ts.Expression,
  factory: FactoryBindingFact | undefined,
  sourceFile: ts.SourceFile,
): readonly (readonly [string, ExportFact])[] {
  const routeMap = factory?.factory === "defineRoutes";
  if (!ts.isCallExpression(expression) || (!routeMap && factory?.factory !== "defineServiceRoutes"))
    return [];
  const map = expression.arguments[routeMap ? 0 : 1];
  if (map === undefined || !ts.isObjectLiteralExpression(map)) return [];
  return map.properties.flatMap((property) => {
    const name =
      property.name !== undefined &&
      (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
        ? property.name.text
        : undefined;
    if (name === undefined || !(MAP_METHODS.has(name) || (routeMap && name === "ALL"))) return [];
    const position = property.getStart(sourceFile);
    const id = routeMap ? entryIdPresence(property) : factory.id;
    const routeFactory = Object.freeze({ ...factory, binding: name, position, id });
    return [[name, { position, binding: name, factory: routeFactory }] as const];
  });
}

/**
 * Whether a `defineRoutes` entry declares its route's `id`: a name never does; an object literal
 * does when it has an `id` property; anything else cannot be read from syntax.
 * @param property - One property of the map.
 * @returns The entry's identity evidence.
 */
function entryIdPresence(property: ts.ObjectLiteralElementLike): FactoryIdPresence {
  if (!ts.isPropertyAssignment(property)) return "unknown";
  let value = property.initializer;
  while (ts.isParenthesizedExpression(value) || ts.isAsExpression(value)) value = value.expression;
  if (ts.isStringLiteralLike(value)) return "omitted";
  if (!ts.isObjectLiteralExpression(value)) return "unknown";
  return value.properties.some((entry) => propertyName(entry.name) === "id")
    ? "explicit"
    : "omitted";
}

/**
 * Adds the per-method route exports of a route map to a module's exports, keeping any export the
 * module declares by name.
 * @param exports - The module's export evidence, extended in place.
 * @param expression - The map's expression: the default export, or the `routes` initializer.
 * @param factory - The factory evidence found for that expression.
 * @param sourceFile - Source that holds the expression.
 * @returns Nothing; updates only the supplied exports.
 */
export function addServiceRouteMapExports(
  exports: Map<string, ExportFact>,
  expression: ts.Expression,
  factory: FactoryBindingFact | undefined,
  sourceFile: ts.SourceFile,
): void {
  for (const [method, fact] of serviceRouteMapExports(expression, factory, sourceFile))
    if (!exports.has(method)) exports.set(method, fact);
}

/**
 * Adds the per-method route exports of a map exported as `const routes`, as a default map gives.
 * @param exports - The module's export evidence, extended in place.
 * @param declaration - An exported variable declaration; any other name is ignored.
 * @param factory - The factory evidence found for its initializer.
 * @param sourceFile - Source that holds the declaration.
 * @returns Nothing; updates only the supplied exports.
 */
export function addRoutesMapExports(
  exports: Map<string, ExportFact>,
  declaration: ts.VariableDeclaration,
  factory: FactoryBindingFact | undefined,
  sourceFile: ts.SourceFile,
): void {
  if (!ts.isIdentifier(declaration.name) || declaration.name.text !== "routes") return;
  if (declaration.initializer !== undefined)
    addServiceRouteMapExports(exports, declaration.initializer, factory, sourceFile);
}
