/**
 * Rule `named-exports`: a descriptor is exported by name under its word (design D2). It rewrites
 * `export default` to `export const <word>`, renames an export that is not the word, and rewrites
 * every import and re-export of it in the application and its tests, keeping each local name.
 * Where the stored ID would follow the export's name, it writes the current ID as `id`, so the rule
 * alone changes no stored ID.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applyTextEdits,
  applied,
  findingAt,
  insertFirst,
  replaceNode,
  walk,
  type TextEdit,
} from "../code-edits.js";
import type { CodeFinding, CodeRule, CodeRuleContext } from "../code-migration.types.js";
import type { OwnEditsOptions } from "./named-exports.types.js";
import { importEdits } from "./named-exports-imports.js";
import { namedExportsPlan, type ExportChange } from "./named-exports-plan.js";
import { declares, descriptorExport, wordAlias } from "./named-exports-source.js";

const RULE = "named-exports";

export const namedExportsRule: CodeRule = {
  id: RULE,
  summary: "Export each descriptor by name under its word, and rewrite its imports",
  guide: "named-exports",
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    const plan = namedExportsPlan(context);
    if (plan.size === 0) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    const own = plan.get(file.path);
    if (own !== undefined) {
      if (own.blocked !== undefined)
        findings.push(
          findingAt(source, source.statements[0] ?? source, RULE, own.blocked, file.path),
        );
      else edits.push(...ownEdits({ source, change: own, findings, path: file.path }));
    }
    // Imports are rewritten after the file's own edits, which may alias one of them.
    const text = applyTextEdits(file.text, edits);
    const after = parseCodeSource(file.path, text);
    return { text: applyTextEdits(text, importEdits(after, file.path, context, plan)), findings };
  },
};

/**
 * Edits that export the file's descriptor under its word.
 * @param options - The parsed descriptor file, its planned change, the findings to extend in place
 * and its project-relative path.
 * @returns The text edits.
 */
function ownEdits(options: OwnEditsOptions): TextEdit[] {
  const { source, change, findings, path } = options;
  const found = descriptorExport(source);
  if (found === undefined) return [];
  const { statement, binding } = found;
  const say = (message: string) => findings.push(findingAt(source, statement, RULE, message, path));
  const did = (message: string) =>
    findings.push(applied(findingAt(source, statement, RULE, message, path)));
  const renamed = binding !== undefined && binding !== change.word;
  const edits: TextEdit[] = [];
  if (binding !== change.word && declares(source, change.word)) {
    // An import holding the word, such as the task a job runs, is aliased; `env.ts`'s `env`
    // helper becomes `envVar`, its current name. Any other binding stops the rule.
    const alias = wordAlias(source, change.word);
    if (alias === undefined) {
      say(`${change.word} is already declared in this file, so the export stays ${change.from}.`);
      return [];
    }
    edits.push(...renameEdits(source, change.word, alias));
  }
  if (ts.isExportAssignment(statement) && binding === undefined) {
    const start = statement.getStart(source);
    const end = statement.expression.getStart(source);
    edits.push({ start, end, text: `export const ${change.word} = ` });
  } else if (ts.isExportAssignment(statement) && binding !== undefined)
    edits.push(...exportDeclarationEdits(source, statement, binding));
  // Every reference is renamed but the removed `export default x;`.
  const removed = ts.isExportAssignment(statement)
    ? [statement.getStart(source), statement.getEnd()]
    : [0, 0];
  if (renamed)
    edits.push(
      ...renameEdits(source, binding, change.word).filter(
        ({ start }) => start < removed[0]! || start >= removed[1]!,
      ),
    );
  const argument = found.call.arguments[0];
  if (change.id !== undefined && argument !== undefined && ts.isObjectLiteralExpression(argument))
    edits.push(insertFirst(source, argument, `id: ${JSON.stringify(change.id)}`));
  did(
    change.id === undefined
      ? `Exported as ${change.word}.`
      : `Exported as ${change.word}; wrote id "${change.id}", so its stored ID stays the same.`,
  );
  return edits;
}

/**
 * Edits that remove `export default x;` and export the declaration of `x` instead. At the end of
 * the file the blank line above the statement goes too, so no blank line ends the file; `\n` and
 * `\r\n` line breaks are both read.
 * @param source - Parsed descriptor file.
 * @param statement - The `export default x;` statement.
 * @param binding - The exported binding, `x`.
 * @returns The text edits.
 */
function exportDeclarationEdits(
  source: CodeSource,
  statement: ts.ExportAssignment,
  binding: string,
): TextEdit[] {
  const text = source.text;
  const at = statement.getStart(source);
  const end = statement.getEnd() + lineBreakAt(text, statement.getEnd()).length;
  const before = text.slice(0, at);
  const blank = ["\r\n\r\n", "\n\n"].find((gap) => before.endsWith(gap));
  // A blank line is two line breaks; the second, which ends the line above, is removed.
  const start = blank !== undefined && text.slice(end).trim() === "" ? at - blank.length / 2 : at;
  const declaration = source.statements.find(
    (other) =>
      ts.isVariableStatement(other) &&
      other.declarationList.declarations.some(
        ({ name }) => ts.isIdentifier(name) && name.text === binding,
      ),
  )!;
  const exported = declaration.getStart(source);
  return [
    { start, end, text: "" },
    { start: exported, end: exported, text: "export " },
  ];
}

/**
 * The line break at an offset.
 * @param text - Source text.
 * @param at - Offset.
 * @returns `\r\n`, `\n`, or an empty string when no line break starts there.
 */
function lineBreakAt(text: string, at: number): string {
  if (text.startsWith("\r\n", at)) return "\r\n";
  return text[at] === "\n" ? "\n" : "";
}

/**
 * Renames every reference to a top-level binding, leaving property names alone.
 * @param source - Parsed file.
 * @param from - Old name.
 * @param to - New name.
 * @returns The text edits.
 */
function renameEdits(source: CodeSource, from: string, to: string): TextEdit[] {
  const edits: TextEdit[] = [];
  walk(source, (node) => {
    if (!ts.isIdentifier(node) || node.text !== from) return;
    const parent = node.parent;
    if (ts.isPropertyAccessExpression(parent) && parent.name === node) return;
    if (
      (ts.isPropertyAssignment(parent) ||
        ts.isMethodDeclaration(parent) ||
        ts.isPropertySignature(parent)) &&
      parent.name === node
    )
      return;
    if (ts.isImportSpecifier(parent) && parent.propertyName === undefined)
      return void edits.push(replaceNode(source, node, `${from} as ${to}`));
    if (ts.isImportSpecifier(parent) && parent.propertyName === node) return;
    if (ts.isShorthandPropertyAssignment(parent))
      return void edits.push(replaceNode(source, node, `${from}: ${to}`));
    edits.push(replaceNode(source, node, to));
  });
  return edits;
}
