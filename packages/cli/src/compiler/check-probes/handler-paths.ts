/**
 * Reads the property paths a handler takes from its context (design D3), for
 * `RELKIT_DEPENDENCY_UNUSED`: `context.cache.orders.prices` is the path `cache.orders.prices`. A context
 * used any other way, such as passed to a helper, uses everything.
 */
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";

/** Paths read from the context, or `"all"` when it escapes. */
export type HandlerPaths = readonly (readonly string[])[] | "all";

/**
 * The handler function of a definition's options, an arrow, a function or a method.
 * @param options - The options object.
 * @returns The handler, or undefined.
 */
export function handlerOf(
  options: ts.ObjectLiteralExpression,
  name = "handler",
): ts.SignatureDeclaration | undefined {
  const method = options.properties.find(
    (item): item is ts.MethodDeclaration =>
      ts.isMethodDeclaration(item) && item.name.getText() === name,
  );
  if (method !== undefined) return method;
  const value = field(options, name);
  const handler = value === undefined ? undefined : unwrap(value);
  return handler !== undefined && (ts.isArrowFunction(handler) || ts.isFunctionExpression(handler))
    ? handler
    : undefined;
}

/**
 * The paths the handler and its `onBefore` and `onAfter` hooks read from the context, which all
 * three receive as their second parameter.
 * @param options - The definition's options.
 * @returns The paths together; "all" when any of them passes the context on.
 */
export function definitionPaths(options: ts.ObjectLiteralExpression): HandlerPaths {
  const read = ["handler", "onBefore", "onAfter"].flatMap((name): HandlerPaths[] => {
    const fn = handlerOf(options, name);
    if (fn !== undefined) return [handlerPaths(fn)];
    // A hook written elsewhere may read anything.
    return name !== "handler" && field(options, name) !== undefined ? ["all"] : [];
  });
  if (read.includes("all")) return "all";
  return read.flatMap((paths) => paths as Exclude<HandlerPaths, "all">);
}

/**
 * The paths a handler reads from its second parameter.
 * @param handler - The handler.
 * @returns The paths; no second parameter reads nothing.
 */
export function handlerPaths(handler: ts.SignatureDeclaration): HandlerPaths {
  const parameter = handler.parameters[1];
  if (parameter === undefined || !("body" in handler) || handler.body === undefined) return [];
  const roots = new Map<string, readonly string[]>();
  if (ts.isIdentifier(parameter.name)) roots.set(parameter.name.text, []);
  else if (ts.isObjectBindingPattern(parameter.name)) {
    for (const element of parameter.name.elements) {
      if (element.dotDotDotToken !== undefined || !ts.isIdentifier(element.name)) return "all";
      const key = element.propertyName?.getText() ?? element.name.text;
      roots.set(element.name.text, [key]);
    }
  } else return "all";
  const paths: string[][] = [];
  let escapes = false;
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && roots.has(node.text) && !isPropertyName(node)) {
      const path = [...roots.get(node.text)!];
      let current: ts.Node = node;
      while (
        ts.isPropertyAccessExpression(current.parent) &&
        current.parent.expression === current
      ) {
        path.push(current.parent.name.text);
        current = current.parent;
      }
      // A bare context or kind map handed on uses everything below it.
      if (path.length === 0) escapes = true;
      else paths.push(path);
    }
    ts.forEachChild(node, visit);
  };
  visit(handler.body);
  return escapes ? "all" : paths;
}

/**
 * Whether a declared entry is on a path the handler reads. A path that stops above the entry hands on
 * everything below it, so it counts.
 * @param paths - The handler's paths.
 * @param prefix - The entry's path, such as `["cache", "orders", "prices"]` or `["functions", "billing"]`.
 * @returns True when used.
 */
export function usesPath(paths: HandlerPaths, prefix: readonly string[]): boolean {
  if (paths === "all") return true;
  return paths.some((path) =>
    path.every((part, index) => index >= prefix.length || part === prefix[index]),
  );
}

/** Whether an identifier is the name of a property, not a reference. */
function isPropertyName(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isBindingElement(parent) && parent.propertyName === node)
  );
}
