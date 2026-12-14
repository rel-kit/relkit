/**
 * `RELKIT_DEPRECATED_ROUTE_EXPORTS` (design D8, D17), read from syntax: a `defineRoute` or
 * `defineServiceRoutes` call, and their Effect forms. A route file exports one `routes` map from
 * `defineRoutes` instead. Reported once per call by `relkit check`, at the level of
 * `check.deprecated`; the running application prints nothing and the routes keep working.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";
import { calledFactory } from "./factory-names.js";
import { syntaxWarning } from "./syntax-deprecation.js";

const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#route-map";
const SUGGESTION = `Run relkit migrate: rule route-map rewrites the file into one defineRoutes map. See ${GUIDE}.`;
const EXAMPLE = 'export const routes = defineRoutes({ GET: "orders.getOrder" })';

/** The message of each deprecated factory, by its exported name. */
const MESSAGES: ReadonlyMap<string, string> = new Map([
  ...["defineRoute", "defineRouteEffect"].map(
    (name) =>
      [
        name,
        `This route is defined with ${name}. Export one route map instead: ${EXAMPLE}.`,
      ] as const,
  ),
  ...["defineServiceRoutes", "defineServiceRoutesEffect"].map(
    (name) =>
      [
        name,
        `These routes are defined with ${name}. Write defineRoutes with function names instead: ${EXAMPLE}.`,
      ] as const,
  ),
]);

/**
 * Finds the `defineRoute` and `defineServiceRoutes` calls of one file.
 * @param authored - File and its resolved imports.
 * @param sources - Every authored file, for re-exported factories.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per call.
 */
export function routeExportFindings(
  authored: AuthoredSource,
  sources: AuthoredSources,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const found: Diagnostic[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const message = MESSAGES.get(calledFactory(node.expression, authored, sources));
      if (message !== undefined)
        found.push(
          syntaxWarning(
            source,
            node,
            { code: NORMALIZE_CODES.routeExports, message, suggestion: SUGGESTION },
            projectRoot,
          ),
        );
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
