/**
 * Reads the text regions that `scripts/user-text.ts` checks from TypeScript sources: string
 * literals in CLI files and the error-code catalog's titles, causes and next steps.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "relkit-typescript";

/** A text region to check, with the offset of its first character in the source file. */
export interface Region {
  readonly text: string;
  readonly offset: number;
}

/** Replaces text with spaces of the same length, keeping line breaks and offsets. */
export function blank(text: string): string {
  return text.replace(/[^\n]/gu, " ");
}

/**
 * Collects string literals from a CLI source file. Every string counts for spelling; help text,
 * prompts and `fail()` messages also count for banned terms.
 * @param path - File path, used to recognize help files.
 * @param source - File source.
 * @returns String regions for each rule.
 */
export function cliStrings(
  path: string,
  source: string,
): { readonly strings: Region[]; readonly messages: Region[] } {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const strings: Region[] = [];
  const messages: Region[] = [];
  const help = /\/cli-help[^/]*\.ts$/u.test(path);
  const visit = (node: ts.Node, message: boolean): void => {
    const text = literalText(node);
    if (text !== undefined) {
      const region = { text, offset: node.getStart(file) + 1 };
      strings.push(region);
      if (message || help) messages.push(region);
      return;
    }
    ts.forEachChild(node, (child) => visit(child, message || isMessageArgument(node, child)));
  };
  visit(file, false);
  return { strings, messages };
}

function literalText(node: ts.Node): string | undefined {
  if (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  )
    return node.text;
  return undefined;
}

/**
 * Recognizes the message argument of `fail(code, message)` and text passed to prompt helpers.
 * @param parent - Possible call expression.
 * @param child - Child being visited.
 * @returns Whether the child is a user-facing message.
 */
function isMessageArgument(parent: ts.Node, child: ts.Node): boolean {
  if (!ts.isCallExpression(parent)) return false;
  const callee = parent.expression;
  const name = ts.isIdentifier(callee)
    ? callee.text
    : ts.isPropertyAccessExpression(callee)
      ? `${ts.isIdentifier(callee.expression) ? callee.expression.text : ""}.${callee.name.text}`
      : "";
  if (name === "fail") return parent.arguments[1] === child;
  return name.startsWith("prompt.") && parent.arguments.includes(child as ts.Expression);
}

/**
 * Reads the error-code catalog's titles, causes and next steps from its source files.
 * @param root - Repository root.
 * @returns Each catalog file with its source and its text regions, inline code blanked.
 */
export function catalogRegions(
  root: string,
): { readonly path: string; readonly source: string; readonly regions: Region[] }[] {
  const files = [];
  const codes = "packages/relkit/src/diagnostics/codes/*.ts";
  for (const path of new Bun.Glob(codes).scanSync({ cwd: root })) {
    const source = readFileSync(join(root, path), "utf8");
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    const regions: Region[] = [];
    const visit = (node: ts.Node): void => {
      if (
        ts.isPropertyAssignment(node) &&
        ts.isIdentifier(node.name) &&
        ["title", "happened", "fix"].includes(node.name.text)
      ) {
        const text = literalText(node.initializer);
        if (text !== undefined)
          regions.push({
            text: text.replace(/`[^`]*`/gu, blank),
            offset: node.initializer.getStart(file) + 1,
          });
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
    files.push({ path, source, regions });
  }
  return files;
}
