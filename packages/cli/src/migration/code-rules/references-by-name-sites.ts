/**
 * Places rule `references-by-name` (design D10) reads besides definition options: a route rate
 * limit's `store`, the first argument of `http.transform`, and a tool file written as
 * `fn.asTool({ id, … })`, which becomes `defineTool({ target: "<name>", id, … })`. A tool without a
 * literal `id`, or an `asTool` call anywhere else, stays with a finding, since its ID is derived from
 * the function and a tool by name derives it from its file.
 */
import { nameOfStoredId } from "relkit/contracts";
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import {
  insertFirst,
  literalText,
  objectProperty,
  replaceNode,
  walk,
  type TextEdit,
} from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { addNamedImport } from "../code-imports.js";
import { relkitLocalsOf } from "./rule-support.js";
import { nameOfReference, unwrap } from "./reference-names.js";

/** A reference to write by name: the expression, and the service list a member is read from. */
export interface Site {
  readonly node: ts.Expression;
  readonly list: string;
  /** The name a store written as `{ ref: { kind: "cache", id } }` has, from its stored ID. */
  readonly name?: string;
}

const ROUTE_FACTORIES = ["defineRoute", "defineRoutes", "defineServiceRoutes"].flatMap((name) => [
  name,
  `${name}Effect`,
]);

/**
 * The `store` of each `rateLimit` inside a route factory call, unless it is a name already.
 * @param source - The file.
 * @returns The sites; a `{ ref: { kind: "cache", id } }` object carries the cache's name.
 */
export function rateLimitStores(source: CodeSource): Site[] {
  const factories = relkitLocalsOf(source, ROUTE_FACTORIES);
  if (factories.size === 0) return [];
  const sites: Site[] = [];
  walk(source, (node) => {
    if (!ts.isPropertyAssignment(node) || node.name.getText(source) !== "rateLimit") return;
    if (!insideCall(node, factories)) return;
    const limit = unwrap(node.initializer);
    const store = ts.isObjectLiteralExpression(limit) ? objectProperty(limit, "store") : undefined;
    if (store === undefined || !ts.isPropertyAssignment(store)) return;
    const value = unwrap(store.initializer);
    const id = ts.isObjectLiteralExpression(value) ? cacheRefId(value) : undefined;
    sites.push({
      node: store.initializer,
      list: "cache",
      ...(id === undefined ? {} : { name: nameOfStoredId(id) }),
    });
  });
  return sites;
}

/**
 * The first argument of each `http.transform` or `httpEffects.transform` call on RelKit's builder.
 * @param source - The file.
 * @returns The sites.
 */
export function transformCalls(source: CodeSource): Site[] {
  const builders = relkitLocalsOf(source, ["http", "httpEffects"]);
  const sites: Site[] = [];
  walk(source, (node) => {
    if (!ts.isCallExpression(node) || node.arguments[0] === undefined) return;
    const callee = unwrap(node.expression);
    if (
      ts.isPropertyAccessExpression(callee) &&
      callee.name.text === "transform" &&
      ts.isIdentifier(callee.expression) &&
      builders.has(callee.expression.text)
    )
      sites.push({ node: node.arguments[0], list: "transforms" });
  });
  return sites;
}

/** What the `asTool` rewrite of one file gives. */
export interface AsToolEdits {
  readonly edits: readonly TextEdit[];
  readonly imports: readonly TextEdit[];
  readonly within: readonly ts.Node[];
  readonly done: readonly ts.Node[];
  readonly left: readonly { readonly node: ts.Node; readonly message: string }[];
}

/**
 * Rewrites `export const x = fn.asTool({ id, … })` as `defineTool({ target: "<name>", id, … })`.
 * @param source - The file.
 * @param context - Rule context, to name the function.
 * @returns The edits, the `defineTool` import, the replaced callees, and the calls that stay.
 */
export function asToolEdits(source: CodeSource, context: CodeRuleContext): AsToolEdits {
  const edits: TextEdit[] = [];
  const within: ts.Node[] = [];
  const done: ts.Node[] = [];
  const left: { node: ts.Node; message: string }[] = [];
  walk(source, (node) => {
    if (!ts.isCallExpression(node)) return;
    const callee = unwrap(node.expression);
    if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "asTool") return;
    const stay = (message: string) =>
      left.push({ node, message: `This asTool call stays. ${message}` });
    const options = node.arguments[0];
    const id =
      options !== undefined && ts.isObjectLiteralExpression(options)
        ? objectProperty(options, "id")
        : undefined;
    if (!exportedInitializer(node))
      return stay("Move it to its own tool file as defineTool({ target, … }).");
    if (
      options === undefined ||
      !ts.isObjectLiteralExpression(options) ||
      id === undefined ||
      !ts.isPropertyAssignment(id) ||
      literalText(id.initializer) === undefined
    )
      return stay(
        "Its tool ID is derived from the function; write defineTool with that id by hand.",
      );
    const named = nameOfReference(source, callee.expression, context);
    if (!("name" in named)) return stay(named.reason);
    edits.push(
      replaceNode(source, callee, "defineTool"),
      insertFirst(source, options, `target: ${JSON.stringify(named.name)}`),
    );
    within.push(callee);
    done.push(node);
  });
  const added =
    done.length === 0 ? undefined : addNamedImport(source, "relkit/tools", "defineTool");
  return { edits, imports: added === undefined ? [] : [added], within, done, left };
}

/** The literal ID of `{ ref: { kind: "cache", id: "…" } }`. */
function cacheRefId(store: ts.ObjectLiteralExpression): string | undefined {
  const ref = objectProperty(store, "ref");
  const value =
    ref !== undefined && ts.isPropertyAssignment(ref) ? unwrap(ref.initializer) : undefined;
  if (value === undefined || !ts.isObjectLiteralExpression(value)) return undefined;
  const read = (key: string) => {
    const property = objectProperty(value, key);
    return property !== undefined && ts.isPropertyAssignment(property)
      ? literalText(property.initializer)
      : undefined;
  };
  const id = read("id");
  return read("kind") === "cache" && id?.includes(".") === true ? id : undefined;
}

/** Whether a node sits inside a call of one of the given local functions. */
function insideCall(node: ts.Node, callees: ReadonlySet<string>): boolean {
  for (let parent = node.parent; parent !== undefined; parent = parent.parent)
    if (
      ts.isCallExpression(parent) &&
      ts.isIdentifier(parent.expression) &&
      callees.has(parent.expression.text)
    )
      return true;
  return false;
}

/** Whether a call is the whole initializer of an exported top-level `const`. */
function exportedInitializer(call: ts.CallExpression): boolean {
  const statement = call.parent?.parent?.parent;
  return (
    ts.isVariableDeclaration(call.parent) &&
    statement !== undefined &&
    ts.isVariableStatement(statement) &&
    statement.parent === call.getSourceFile() &&
    statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) === true
  );
}
