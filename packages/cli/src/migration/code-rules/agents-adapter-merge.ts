/**
 * The merge step of rule `agents-adapter-import`: once every deprecated agents specifier reads
 * `relkit/agents/adapter`, the file's plain named imports of the adapter become one value import and
 * one `import type`, each at its first declaration, with repeated specifiers dropped. Comments are
 * kept: a comment inside the braces stays beside its specifier (the braces are then written one
 * specifier per line), and a comment above or after a removed declaration moves to the kept one.
 */
import { AGENTS_ADAPTER } from "../../compiler/check-probes/agent-subpath-deprecation.js";
import { applyTextEdits, type TextEdit } from "../code-edits.js";
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import type { NamedAdapterImport } from "./agents-adapter-merge.types.js";

/**
 * Merges the plain named imports of `relkit/agents/adapter` in one file, value and type imports
 * apart, into the first declaration of each.
 * @param source - The file after its specifiers were rewritten.
 * @returns The file's new text.
 */
export function mergeAdapterImports(source: CodeSource): string {
  const edits: TextEdit[] = [];
  const named = source.statements.filter(isNamedAdapterImport);
  for (const typeOnly of [false, true]) {
    const declarations = named.filter((item) => item.importClause.isTypeOnly === typeOnly);
    const [first, ...rest] = declarations;
    if (first === undefined || rest.length === 0) continue;
    const bindings = first.importClause.namedBindings;
    edits.push({
      start: bindings.getStart(source),
      end: bindings.getEnd(),
      text: mergedBraces(source, declarations),
    });
    const moved = rest.flatMap((declaration) => outerComments(source, declaration));
    if (moved.length > 0)
      edits.push({
        start: first.getStart(source),
        end: first.getStart(source),
        text: lines(moved),
      });
    for (const declaration of rest) edits.push(removal(source, declaration));
  }
  return applyTextEdits(source.text, edits);
}

/**
 * Tells whether a statement imports only named bindings from the adapter, so it can be merged.
 * @param statement - Any top-level statement.
 * @returns True for `import { … } from "relkit/agents/adapter"` and its `import type` form.
 */
function isNamedAdapterImport(statement: ts.Statement): statement is NamedAdapterImport {
  if (!ts.isImportDeclaration(statement)) return false;
  if (!ts.isStringLiteral(statement.moduleSpecifier)) return false;
  if (statement.moduleSpecifier.text !== AGENTS_ADAPTER) return false;
  const clause = statement.importClause;
  return (
    clause !== undefined &&
    clause.name === undefined &&
    clause.namedBindings !== undefined &&
    ts.isNamedImports(clause.namedBindings)
  );
}

/**
 * Writes the merged braces: `{ a, b }` when no specifier has a comment, else one line each.
 * @param source - Parsed file.
 * @param declarations - The declarations to merge, in source order.
 * @returns The new braces.
 */
function mergedBraces(source: CodeSource, declarations: readonly NamedAdapterImport[]): string {
  const seen = new Set<string>();
  const entries: string[] = [];
  let commented = false;
  for (const declaration of declarations) {
    const elements = declaration.importClause.namedBindings.elements;
    let after = declaration.importClause.namedBindings.getStart(source) + 1;
    for (const element of elements) {
      const name = element.getText(source);
      // A comment after `{` on its own line is trailing trivia of the brace; keep it with the first.
      const opening = element === elements[0] ? comments(source, element.pos, "trailing") : [];
      const leading = [...opening, ...comments(source, element.pos, "leading")];
      after = afterComma(source, element.getEnd());
      const trailing = comments(source, after, "trailing");
      commented ||= leading.length > 0 || trailing.length > 0;
      entries.push(...leading);
      if (!seen.has(name)) entries.push([`${name},`, ...trailing].join(" "));
      else entries.push(...trailing);
      seen.add(name);
    }
    const tail = comments(source, after, "leading");
    commented ||= tail.length > 0;
    entries.push(...tail);
  }
  if (!commented) return `{ ${[...seen].join(", ")} }`;
  return `{\n${entries.map((entry) => `  ${entry}`).join("\n")}\n}`;
}

/**
 * Reads the comments at a position: `leading` ones start on a later line, `trailing` ones on the same.
 * @param source - Parsed file.
 * @param position - Where the trivia starts.
 * @param kind - Which comments to read.
 * @returns The comments' text.
 */
function comments(source: CodeSource, position: number, kind: "leading" | "trailing"): string[] {
  const ranges =
    kind === "leading"
      ? ts.getLeadingCommentRanges(source.text, position)
      : ts.getTrailingCommentRanges(source.text, position);
  return (ranges ?? []).map((range) => source.text.slice(range.pos, range.end));
}

/**
 * Finds the end of a specifier's comma, or the specifier's end when it has none.
 * @param source - Parsed file.
 * @param end - The specifier's end.
 * @returns The position after the comma.
 */
function afterComma(source: CodeSource, end: number): number {
  const comma = /^\s*,/.exec(source.text.slice(end));
  return comma === null ? end : end + comma[0].length;
}

/**
 * Reads the comments above and after a declaration that is removed, so they can be moved.
 * @param source - Parsed file.
 * @param declaration - The declaration.
 * @returns Its leading comments, then its trailing ones on the same line.
 */
function outerComments(source: CodeSource, declaration: ts.ImportDeclaration): string[] {
  return [
    ...comments(source, declaration.pos, "leading"),
    ...comments(source, declaration.getEnd(), "trailing"),
  ];
}

/**
 * Joins comments into lines to put above a declaration.
 * @param texts - Comment texts.
 * @returns One comment per line, each ending with a line break.
 */
function lines(texts: readonly string[]): string {
  return texts.map((text) => `${text}\n`).join("");
}

/**
 * Removes a whole declaration with the comments around it and the line break after it.
 * @param source - Parsed file.
 * @param declaration - The import to remove.
 * @returns The edit.
 */
function removal(source: CodeSource, declaration: ts.ImportDeclaration): TextEdit {
  const leading = ts.getLeadingCommentRanges(source.text, declaration.pos) ?? [];
  const trailing = ts.getTrailingCommentRanges(source.text, declaration.getEnd()) ?? [];
  const start = leading[0]?.pos ?? declaration.getStart(source);
  const end = trailing.at(-1)?.end ?? declaration.getEnd();
  const lineBreak = /^\r?\n/.exec(source.text.slice(end, end + 2))?.[0].length ?? 0;
  return { start, end: end + lineBreak, text: "" };
}
