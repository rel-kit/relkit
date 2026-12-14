/**
 * `RELKIT_DEPRECATED_REFERENCE_IMPORTS` (design D10, D17), read from syntax: a reference written as an
 * imported descriptor where a name now goes. That is a job's `task`, a tool's `target`, an agent's
 * `tools`, a route rate limit's `store` and the first argument of `http.transform`, plus every
 * `.asTool()` call. Reported once per definition or call by `relkit check`, at the level of
 * `check.deprecated`; the running application prints nothing and the reference keeps working.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";
import { calledFactory } from "./factory-names.js";
import { syntaxWarning, writtenAsNames } from "./syntax-deprecation.js";

const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#references-by-name";
const SUGGESTION = `Run relkit migrate: rule references-by-name writes the names. See ${GUIDE}.`;

/** The option of each definition that takes a name, with its message. */
const OPTIONS: ReadonlyMap<string, { readonly option: string; readonly message: string }> = new Map(
  (
    [
      [
        "Job",
        "task",
        'This job names its task by import. Write its name: task: "orders.exportOrders".',
      ],
      [
        "Tool",
        "target",
        'This tool names its function by import. Write its name: target: "orders.getOrder".',
      ],
      [
        "Agent",
        "tools",
        'This agent lists its tools by import. List their names: tools: ["orders.lookupOrder"].',
      ],
    ] as const
  ).flatMap(([kind, option, message]) =>
    [`define${kind}`, `define${kind}Effect`].map((name) => [name, { option, message }] as const),
  ),
);

/** Route factories whose options may hold a rate limit. */
const ROUTE_FACTORIES = new Set(
  ["defineRoute", "defineRoutes", "defineServiceRoutes"].flatMap((name) => [name, `${name}Effect`]),
);

const AS_TOOL =
  'asTool makes a tool from an imported function. Define the tool by name instead: defineTool({ target: "orders.getOrder", … }).';
const STORE =
  'This rate limit names its store by import. Write the cache\'s name: store: "orders.rateLimits".';
const TRANSFORM =
  'This mapping names its transform by import. Write its name: http.transform("orders.normalizeId", …).';

/**
 * Finds the references by import of one file.
 * @param authored - File and its resolved imports.
 * @param sources - Every authored file, for re-exported factories.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per definition or call.
 */
export function referenceImportFindings(
  authored: AuthoredSource,
  sources: AuthoredSources,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const found: Diagnostic[] = [];
  const report = (node: ts.Node, message: string): void => {
    const deprecation = { code: NORMALIZE_CODES.referenceImports, message, suggestion: SUGGESTION };
    found.push(syntaxWarning(source, node, deprecation, projectRoot));
  };
  const visit = (node: ts.Node, inRoute: boolean): void => {
    let route = inRoute;
    if (ts.isCallExpression(node)) {
      const factory = calledFactory(node.expression, authored, sources);
      const options = node.arguments[0] && unwrap(node.arguments[0]);
      const named = OPTIONS.get(factory);
      const value =
        named !== undefined && options !== undefined && ts.isObjectLiteralExpression(options)
          ? field(options, named.option)
          : undefined;
      if (named !== undefined && value !== undefined && !writtenAsNames(value, source))
        report(value, named.message);
      if (callsMember(node, "asTool")) report(node, AS_TOOL);
      if (isTransform(node, authored, sources) && !firstIsName(node, source))
        report(node, TRANSFORM);
      route ||= ROUTE_FACTORIES.has(factory);
    }
    if (route && ts.isPropertyAssignment(node) && node.name.getText(source) === "rateLimit") {
      const limit = unwrap(node.initializer);
      const store = ts.isObjectLiteralExpression(limit) ? field(limit, "store") : undefined;
      if (store !== undefined && !writtenAsNames(store, source)) report(store, STORE);
    }
    ts.forEachChild(node, (child) => visit(child, route));
  };
  visit(source, false);
  return found;
}

/** True for a call of a member with the given name, such as `getOrder.asTool()`. */
function callsMember(call: ts.CallExpression, member: string): boolean {
  const callee = unwrap(call.expression);
  return ts.isPropertyAccessExpression(callee) && callee.name.text === member;
}

/** True for `http.transform(...)` or `httpEffects.transform(...)` on RelKit's mapping builder. */
function isTransform(
  call: ts.CallExpression,
  authored: AuthoredSource,
  sources: AuthoredSources,
): boolean {
  const callee = unwrap(call.expression);
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "transform") return false;
  if (!ts.isIdentifier(callee.expression)) return false;
  const builder = calledFactory(callee.expression, authored, sources);
  return builder === "http" || builder === "httpEffects";
}

function firstIsName(call: ts.CallExpression, source: ts.SourceFile): boolean {
  const first = call.arguments[0];
  return first === undefined || writtenAsNames(first, source);
}
