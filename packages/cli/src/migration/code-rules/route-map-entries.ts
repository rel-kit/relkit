/**
 * Entries of rule `route-map` (design D8): one `defineRoute` options object, or one method of a
 * `defineServiceRoutes` map, written as a `defineRoutes` entry. A function route names its target
 * (`"orders.getOrder"`, or `{ target: "orders.getOrder", …options }`); a raw route keeps its handler,
 * options and `dependencies`. An `id` equal to the one the method and path derive is dropped, and any
 * other `id` is kept, so every route ID stays the same.
 */
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import {
  applyTextEdits,
  literalText,
  objectProperty,
  propertyName,
  removeProperty,
  replaceNode,
  walk,
  type TextEdit,
} from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { encodeRouteId } from "../../compiler/discovery/source-id-route.js";
import { parseRouteFilePath } from "../../compiler/route-file.js";
import { relkitLocalsOf } from "./rule-support.js";
import { nameOfReference, serviceMemberName, unwrap } from "./reference-names.js";
import { handlerDependencies, type HandlerPlan } from "./route-map-handlers.js";

/** Methods a route map takes; `ALL` takes a handler only. */
export const ROUTE_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

/** An entry the rule could write, or the node it stopped at and why. */
export type EntryResult =
  | {
      readonly text: string;
      /** The expressions the entry no longer holds, whose imports may go. */
      readonly replaced: readonly ts.Node[];
      readonly notes: HandlerPlan["notes"];
    }
  | { readonly node: ts.Node; readonly reason: string };

/** Edits of a map written in place, or the node the rule stopped at and why. */
export type MapResult =
  { readonly edits: readonly TextEdit[] } | { readonly node: ts.Node; readonly reason: string };

/**
 * The entry a `defineRoute(options)` export becomes.
 * @param source - The route file.
 * @param options - The options object.
 * @param method - The exported method, such as `GET`.
 * @param derived - The route ID its method and path derive.
 * @param context - Rule context, to name the target.
 * @returns The entry text, the expressions it replaced and notes on its handler, or why it stays.
 */
export function routeEntry(
  source: CodeSource,
  options: ts.ObjectLiteralExpression,
  method: string,
  derived: string | undefined,
  context: CodeRuleContext,
): EntryResult {
  const id = redundantId(source, options, derived);
  const target = objectProperty(options, "target");
  if (target === undefined) {
    if (objectProperty(options, "handler") === undefined)
      return { node: options, reason: "This route has neither a target nor a handler." };
    const handled = handlerDependencies(source, options, context);
    const text = within(source, options, [...id, ...handled.edits]);
    return { text, replaced: handled.replaced, notes: handled.notes };
  }
  if (!ROUTE_METHODS.has(method))
    return { node: options, reason: `${method} cannot name a function in a route map.` };
  const expression = ts.isPropertyAssignment(target) ? target.initializer : target.name;
  const named = nameOfReference(source, expression, context);
  if (!("name" in named)) return { node: expression, reason: named.reason };
  const literal = JSON.stringify(named.name);
  const replaced = [expression];
  if (options.properties.length - id.length === 1) return { text: literal, replaced, notes: [] };
  const edit = replaceNode(source, target, `target: ${literal}`);
  return { text: within(source, options, [...id, edit]), replaced, notes: [] };
}

/**
 * The edits that turn a `defineServiceRoutes(service, map)` map into a `defineRoutes` map in place.
 * @param source - The route file.
 * @param service - The service's local binding.
 * @param map - The method map.
 * @param derive - The route ID a method derives.
 * @param context - Rule context, to name the members.
 * @returns The edits, or why the map stays.
 */
export function serviceMapEdits(
  source: CodeSource,
  service: string,
  map: ts.ObjectLiteralExpression,
  derive: (method: string) => string | undefined,
  context: CodeRuleContext,
): MapResult {
  const edits: TextEdit[] = [];
  for (const property of map.properties) {
    const method = property.name === undefined ? undefined : propertyName(property.name);
    if (!ts.isPropertyAssignment(property) || method === undefined || !ROUTE_METHODS.has(method))
      return { node: property, reason: "This entry is not a method the rule can move." };
    const entry = unwrap(property.initializer);
    const member = literalText(entry);
    if (member !== undefined) {
      const named = serviceMemberName(source, service, member, context);
      if (!("name" in named)) return { node: entry, reason: named.reason };
      edits.push(replaceNode(source, entry, JSON.stringify(named.name)));
      continue;
    }
    if (!ts.isObjectLiteralExpression(entry))
      return {
        node: entry,
        reason: "This entry is not a member name or options the rule can read.",
      };
    const id = redundantId(source, entry, derive(method));
    const key = objectProperty(entry, "member");
    const name =
      key !== undefined && ts.isPropertyAssignment(key) ? literalText(key.initializer) : undefined;
    if (key === undefined || name === undefined) {
      edits.push(...id);
      continue;
    }
    const named = serviceMemberName(source, service, name, context);
    if (!("name" in named)) return { node: key, reason: named.reason };
    const literal = JSON.stringify(named.name);
    if (entry.properties.length - id.length === 1) edits.push(replaceNode(source, entry, literal));
    else edits.push(...id, replaceNode(source, key, `target: ${literal}`));
  }
  return { edits };
}

/** The removal of an `id` equal to the derived route ID, or nothing. */
function redundantId(
  source: CodeSource,
  options: ts.ObjectLiteralExpression,
  derived: string | undefined,
): TextEdit[] {
  const id = objectProperty(options, "id");
  const value =
    id !== undefined && ts.isPropertyAssignment(id) ? literalText(id.initializer) : undefined;
  return id !== undefined && value !== undefined && value === derived
    ? [removeProperty(source, id)]
    : [];
}

/** The text of a node with edits inside it applied. */
function within(source: CodeSource, node: ts.Node, edits: readonly TextEdit[]): string {
  const start = node.getStart(source);
  const shifted = edits.map((edit) => ({
    ...edit,
    start: edit.start - start,
    end: edit.end - start,
  }));
  return applyTextEdits(source.text.slice(start, node.end), shifted);
}

/** The route ID a method of this file derives, or undefined when the path cannot be read. */
export function deriver(path: string): (method: string) => string | undefined {
  let canonical: string | undefined;
  try {
    canonical = parseRouteFilePath(path).canonicalPath;
  } catch {
    // A file outside the route convention derives nothing; every explicit `id` is then kept.
  }
  return (method) => {
    if (canonical === undefined) return undefined;
    try {
      return encodeRouteId(method, canonical);
    } catch {
      return undefined;
    }
  };
}

/** The calls of RelKit's Effect route factories, which the rule lists but does not move. */
export function effectCalls(source: CodeSource): ts.CallExpression[] {
  const locals = relkitLocalsOf(source, ["defineRouteEffect", "defineServiceRoutesEffect"]);
  const calls: ts.CallExpression[] = [];
  walk(source, (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      locals.has(node.expression.text)
    )
      calls.push(node);
  });
  return calls;
}
