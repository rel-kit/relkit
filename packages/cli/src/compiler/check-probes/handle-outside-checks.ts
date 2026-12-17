/**
 * `RELKIT_HANDLE_UNDECLARED` (`check.handleOutsideStartup`, off by default; design D9): a `getRelkit()`
 * call in a middleware handler, owned middleware's included, or a raw route handler, read from syntax. Those may declare
 * `dependencies` instead, which puts the calls in the graph. `server.onStart`, scripts and helpers
 * called from a handler are never read. Each finding is a warning here; the rule's level decides how
 * it is reported.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { unwrap } from "../event-source-diagnostics-support.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";
import { calledFactory } from "./factory-names.js";
import { handleCalls } from "./handler-checks.js";
import { handlerOf } from "./handler-paths.js";

/** A handler that may take the handle, and which argument its declared clients would be. */
interface OutsideHandler {
  readonly handler: ts.SignatureDeclaration;
  readonly what: "middleware" | "raw route";
}

/**
 * Finds the `getRelkit()` calls in the middleware and raw route handlers of one file.
 * @param authored - File and its resolved imports.
 * @param sources - Every authored file.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per call.
 */
export function handleOutsideFindings(
  authored: AuthoredSource,
  sources: AuthoredSources,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const found: Diagnostic[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node))
      for (const { handler, what } of outsideHandlers(node, authored, sources))
        for (const call of handleCalls(handler)) {
          const point = source.getLineAndCharacterOfPosition(call.getStart(source));
          const argument = what === "middleware" ? "third" : "second";
          found.push(
            createDiagnostic(
              {
                code: NORMALIZE_CODES.handleUndeclared,
                severity: "warning",
                message: `This ${what} calls getRelkit(): the call runs as system, and the graph does not show it.`,
                suggestion: `Declare what the ${what} uses in dependencies and call it on the handler's ${argument} argument.`,
                file: source.fileName,
                line: point.line + 1,
                column: point.character + 1,
              },
              { projectRoot },
            ),
          );
        }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The middleware or raw route handlers written inline in one call. */
function outsideHandlers(
  call: ts.CallExpression,
  authored: AuthoredSource,
  sources: AuthoredSources,
): readonly OutsideHandler[] {
  const factory = calledFactory(call.expression, authored, sources);
  if (factory === "defineMiddleware") {
    // Owned middleware, `defineMiddleware({ handler })`, has no path: its options come first.
    const written = call.arguments.length === 1 ? call.arguments[0] : call.arguments[1];
    const argument = written && unwrap(written);
    if (argument === undefined) return [];
    if (ts.isArrowFunction(argument) || ts.isFunctionExpression(argument))
      return [{ handler: argument, what: "middleware" }];
    return inlineHandler(argument, "middleware");
  }
  const options = call.arguments[0] && unwrap(call.arguments[0]);
  if (options === undefined || !ts.isObjectLiteralExpression(options)) return [];
  if (factory === "defineRoute") return inlineHandler(options, "raw route");
  if (factory !== "defineRoutes") return [];
  return options.properties.flatMap((entry) =>
    ts.isPropertyAssignment(entry) ? inlineHandler(unwrap(entry.initializer), "raw route") : [],
  );
}

/** The inline `handler` of an options object, if it has one. */
function inlineHandler(options: ts.Expression, what: OutsideHandler["what"]): OutsideHandler[] {
  if (!ts.isObjectLiteralExpression(options)) return [];
  const handler = handlerOf(options);
  return handler === undefined ? [] : [{ handler, what }];
}
