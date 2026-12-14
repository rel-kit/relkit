/**
 * Two `relkit check` rules read from a handler's syntax: `RELKIT_DEPENDENCY_UNUSED`
 * (`check.dependencyUnused`), a listed dependency no handler path uses, and `RELKIT_HANDLE_IN_HANDLER`
 * (`check.handleInHandler`), `getRelkit()` inside a function, task or event-function handler. Each is a
 * warning here; the rule's level decides how it is reported.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";
import { calledFactory } from "./factory-names.js";
import { definitionPaths, handlerOf, usesPath } from "./handler-paths.js";

const HANDLERS = new Set(["defineFunction", "defineEventFunction", "defineTask"]);

/**
 * Finds the unused list entries and the handles taken inside handlers of one file.
 * @param authored - File and its resolved imports.
 * @param sources - Every authored file.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per finding.
 */
export function handlerFindings(
  authored: AuthoredSource,
  sources: AuthoredSources,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const found: Diagnostic[] = [];
  const report: Report = (node, code, message, suggestion) => {
    const point = source.getLineAndCharacterOfPosition(node.getStart(source));
    found.push(
      createDiagnostic(
        {
          code,
          severity: "warning",
          message,
          suggestion,
          file: source.fileName,
          line: point.line + 1,
          column: point.character + 1,
        },
        { projectRoot },
      ),
    );
  };
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      HANDLERS.has(calledFactory(node.expression, authored, sources))
    ) {
      const options = node.arguments[0] && unwrap(node.arguments[0]);
      if (options !== undefined && ts.isObjectLiteralExpression(options))
        definitionFindings(options, report);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Each string of each list under `dependencies`, with its kind. */
function listEntries(options: ts.ObjectLiteralExpression): readonly [string, string, ts.Node][] {
  const value = field(options, "dependencies");
  const dependencies = value === undefined ? undefined : unwrap(value);
  if (dependencies === undefined || !ts.isObjectLiteralExpression(dependencies)) return [];
  return dependencies.properties.flatMap((property) => {
    if (!ts.isPropertyAssignment(property)) return [];
    const list = unwrap(property.initializer);
    if (!ts.isArrayLiteralExpression(list)) return [];
    const kind = property.name.getText();
    return list.elements.flatMap((element): [string, string, ts.Node][] =>
      ts.isStringLiteralLike(element) ? [[kind, element.text, element]] : [],
    );
  });
}

/** The context path of an entry: `database` for the default database. */
function entryPath(kind: string, entry: string): readonly string[] {
  if (kind === "databases") return entry === "database" ? ["database"] : ["databases", entry];
  return [kind, ...entry.split(".")];
}

/** Reports a finding at a node. */
type Report = (node: ts.Node, code: string, message: string, suggestion: string) => void;

/**
 * The findings of one definition: unused list entries, read by the handler and its hooks, and
 * `getRelkit()` calls in the handler.
 * @param options - The definition's options.
 * @param report - Where findings go.
 */
function definitionFindings(options: ts.ObjectLiteralExpression, report: Report): void {
  const handler = handlerOf(options);
  if (handler === undefined) return;
  const paths = definitionPaths(options);
  for (const [kind, entry, literal] of listEntries(options))
    if (!usesPath(paths, entryPath(kind, entry)))
      report(
        literal,
        NORMALIZE_CODES.dependencyUnused,
        `The dependency "${entry}" in ${kind} is declared but its handler never uses it.`,
        "Remove it from dependencies, or use it in the handler.",
      );
  for (const call of handleCalls(handler))
    report(
      call,
      NORMALIZE_CODES.handleInHandler,
      "This handler calls getRelkit(): the call runs as system, and the graph does not show it.",
      "List what the handler uses in dependencies and call it on the context, so the call keeps the caller's identity and trace.",
    );
}

/** The name a call goes to: `getRelkit` for both `getRelkit()` and `relkit.getRelkit()`. */
function calleeName(callee: ts.Expression): string {
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return "";
}

/**
 * The `getRelkit()` calls in a handler's body.
 * @param handler - A handler function.
 * @returns The calls, in source order.
 */
export function handleCalls(handler: ts.SignatureDeclaration): readonly ts.CallExpression[] {
  const calls: ts.CallExpression[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      if (calleeName(unwrap(node.expression)) === "getRelkit") calls.push(node);
    }
    ts.forEachChild(node, visit);
  };
  if ("body" in handler && handler.body !== undefined) visit(handler.body);
  return calls;
}
