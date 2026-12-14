/**
 * Rewrites, for rule `named-exports`, the imports and re-exports of descriptor files whose export
 * moves to their word, keeping every local name.
 */
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import { replaceNode, type TextEdit } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { resolveSource } from "./descriptor-bindings.js";
import type { ExportChange } from "./named-exports-plan.js";

/**
 * Edits that rewrite imports and re-exports of planned files, keeping every local name.
 * @param source - Parsed file.
 * @param path - Project-relative path.
 * @param context - Rule context with every source.
 * @param plan - The planned changes.
 * @returns The text edits.
 */
export function importEdits(
  source: CodeSource,
  path: string,
  context: CodeRuleContext,
  plan: ReadonlyMap<string, ExportChange>,
): TextEdit[] {
  const edits: TextEdit[] = [];
  const changeOf = (specifier: ts.Expression | undefined) => {
    if (specifier === undefined || !ts.isStringLiteral(specifier)) return undefined;
    const target = resolveSource(context, path, specifier.text);
    const change = target === undefined ? undefined : plan.get(target);
    return change?.blocked === undefined ? change : undefined;
  };
  const spec = (word: string, local: string, typeOnly: boolean) =>
    `${typeOnly ? "type " : ""}${local === word ? word : `${word} as ${local}`}`;
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && statement.importClause !== undefined) {
      const change = changeOf(statement.moduleSpecifier);
      const clause = statement.importClause;
      if (
        change === undefined ||
        (clause.namedBindings !== undefined && ts.isNamespaceImport(clause.namedBindings))
      )
        continue;
      const named =
        clause.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings)
          ? clause.namedBindings.elements
          : [];
      const moved = named.some(
        (element) => (element.propertyName ?? element.name).text === change.from,
      );
      if (!moved && (clause.name === undefined || change.from !== "default")) continue;
      const parts = [
        ...(clause.name !== undefined && change.from === "default"
          ? [spec(change.word, clause.name.text, false)]
          : []),
        ...named.map((element) =>
          (element.propertyName ?? element.name).text === change.from
            ? spec(change.word, element.name.text, element.isTypeOnly)
            : element.getText(source),
        ),
      ];
      const keptDefault =
        clause.name !== undefined && change.from !== "default" ? `${clause.name.text}, ` : "";
      edits.push(
        replaceNode(
          source,
          clause,
          `${clause.isTypeOnly ? "type " : ""}${keptDefault}{ ${parts.join(", ")} }`,
        ),
      );
    } else if (
      ts.isExportDeclaration(statement) &&
      statement.exportClause !== undefined &&
      ts.isNamedExports(statement.exportClause)
    ) {
      const change = changeOf(statement.moduleSpecifier);
      if (change === undefined) continue;
      for (const element of statement.exportClause.elements)
        if ((element.propertyName ?? element.name).text === change.from)
          edits.push(
            replaceNode(source, element, spec(change.word, element.name.text, element.isTypeOnly)),
          );
    }
  }
  return edits;
}
