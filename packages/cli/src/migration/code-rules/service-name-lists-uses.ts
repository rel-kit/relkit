/**
 * Finds what keeps a service's member maps for rule `service-name-lists`: a list service exposes no
 * members, so a route map built from it or code that reads `service.member` would break. Routes get
 * their name form from rule `route-map`; until then such a service keeps its maps.
 */
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import { walk } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { resolveSource } from "./descriptor-bindings.js";

/**
 * Why a service must keep its member maps, if anything reads them.
 * @param path - The service's `service.ts`.
 * @param keys - Its member keys.
 * @param context - Rule context with every source.
 * @returns The reason, naming the first file that reads a member, or undefined.
 */
export function memberUse(
  path: string,
  keys: readonly string[],
  context: CodeRuleContext,
): string | undefined {
  const members = new Set(keys);
  for (const [other, text] of context.sources) {
    if (other === path || !/\.[cm]?[jt]sx?$/.test(other) || !text.includes("service")) continue;
    const source = parseCodeSource(other, text);
    const locals = new Set<string>();
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
        continue;
      if (resolveSource(context, other, statement.moduleSpecifier.text) !== path) continue;
      const clause = statement.importClause;
      if (clause?.name !== undefined) locals.add(clause.name.text);
      const named = clause?.namedBindings;
      if (named !== undefined && ts.isNamedImports(named))
        for (const element of named.elements) locals.add(element.name.text);
    }
    if (locals.size === 0) continue;
    let reason: string | undefined;
    walk(source, (node) => {
      if (reason !== undefined) return;
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "defineServiceRoutes" &&
        node.arguments[0] !== undefined &&
        ts.isIdentifier(node.arguments[0]) &&
        locals.has(node.arguments[0].text)
      )
        reason = `${other} builds a route map from it with defineServiceRoutes, which resolves entries by member key.`;
      else if (
        ts.isPropertyAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        locals.has(node.expression.text) &&
        members.has(node.name.text)
      )
        reason = `${other} reads its member ${node.name.text}.`;
    });
    if (reason !== undefined)
      return `${reason} A list service exposes no members, so its maps stay until that code names the descriptor instead; rule route-map does this for routes.`;
  }
  return undefined;
}
