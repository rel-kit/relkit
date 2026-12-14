/**
 * Imports of rule `route-map` (design D8): the route factory the file imported becomes `defineRoutes`
 * from `relkit/routes`, and an import only the moved targets used (a service, a function) goes. The
 * root `relkit` export has no `defineRoutes` yet, so a factory imported from elsewhere is dropped and
 * `defineRoutes` is imported from `relkit/routes`.
 */
import type { codeSyntax as ts, CodeSource } from "../code-parser.js";
import { literalText, replaceNode, type TextEdit } from "../code-edits.js";
import { addNamedImport, namedImports } from "../code-imports.js";
import { isRelkitModule } from "./rule-support.js";
import { importRemovals } from "./service-name-lists.js";

const ROUTES_MODULE = "relkit/routes";

/**
 * The import edits of a moved route file.
 * @param source - The route file.
 * @param factories - Local names of `defineRoute` and `defineServiceRoutes`, no longer called.
 * @param bindings - Local bindings the moved targets read.
 * @param within - The nodes the rule replaced, whose uses of a binding no longer count.
 * @returns The edits.
 */
export function routeFactoryImports(
  source: CodeSource,
  factories: ReadonlySet<string>,
  bindings: ReadonlySet<string>,
  within: readonly ts.Node[],
): TextEdit[] {
  const imported = namedImports(source, isRelkitModule).filter(({ local }) => factories.has(local));
  const hasRoutes = namedImports(source, (module) => module === ROUTES_MODULE).some(
    ({ imported: name, local }) => name === "defineRoutes" && local === "defineRoutes",
  );
  const fromRoutes = imported.filter(
    ({ declaration }) => literalText(declaration.moduleSpecifier) === ROUTES_MODULE,
  );
  // Renaming one specifier while another of its declaration goes would make two edits overlap.
  const renamed = !hasRoutes && fromRoutes.length === 1 ? fromRoutes[0] : undefined;
  const removed = new Set(bindings);
  for (const { local } of imported) removed.add(local);
  if (renamed !== undefined) removed.delete(renamed.local);
  const edits = importRemovals(source, removed, within);
  if (renamed !== undefined) edits.push(replaceNode(source, renamed.specifier, "defineRoutes"));
  else if (!hasRoutes && fromRoutes[0] !== undefined) {
    const start = fromRoutes[0].declaration.getStart(source);
    edits.push({ start, end: start, text: `import { defineRoutes } from "${ROUTES_MODULE}";\n` });
  } else if (!hasRoutes) {
    const added = addNamedImport(source, ROUTES_MODULE, "defineRoutes");
    if (added !== undefined) edits.push(added);
  }
  return edits;
}
