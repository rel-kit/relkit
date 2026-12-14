/** Reads and renames the parts of one file a descriptor rename touches (design D15). */
import { codeSyntax as ts, type CodeSource } from "../migration/code-parser.js";
import { replaceNode, walk, type TextEdit } from "../migration/code-edits.js";
import { descriptorExport } from "../migration/code-rules/named-exports-source.js";

/**
 * The literal `id` of the descriptor a file exports, in its options or, for a prompt or constants,
 * its second argument.
 * @param source - Parsed descriptor file.
 * @returns The string literal, or undefined when the descriptor declares no literal `id`.
 */
export function idLiteralOf(source: CodeSource): ts.StringLiteralLike | undefined {
  const call = descriptorExport(source)?.call;
  for (const argument of call?.arguments ?? []) {
    if (!ts.isObjectLiteralExpression(argument)) continue;
    for (const property of argument.properties)
      if (
        ts.isPropertyAssignment(property) &&
        ts.isIdentifier(property.name) &&
        property.name.text === "id" &&
        ts.isStringLiteralLike(property.initializer)
      )
        return property.initializer;
  }
  return undefined;
}

/**
 * The literal `id` a descriptor file declares.
 * @param source - Parsed descriptor file.
 * @returns The ID as written, or undefined.
 */
export const descriptorIdOf = (source: CodeSource): string | undefined => idLiteralOf(source)?.text;

/**
 * Renames a local binding and its uses in one file. Property names are left alone, and a shorthand
 * property keeps its key unless `keys` says the key is the binding too, as in a service's maps.
 * @param source - Parsed file.
 * @param from - The binding's current name.
 * @param to - Its new name.
 * @param keys - Whether a shorthand property's key follows the binding.
 * @returns The edits.
 */
export function renameBinding(
  source: CodeSource,
  from: string,
  to: string,
  keys: (node: ts.Node) => boolean,
): TextEdit[] {
  const edits: TextEdit[] = [];
  walk(source, (node) => {
    if (!ts.isIdentifier(node) || node.text !== from) return;
    const parent = node.parent;
    if (ts.isShorthandPropertyAssignment(parent))
      edits.push(replaceNode(source, node, keys(parent) ? to : `${from}: ${to}`));
    else if (
      (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
      (ts.isPropertyAssignment(parent) && parent.name === node) ||
      (ts.isImportSpecifier(parent) && parent.propertyName !== undefined && parent.name === node) ||
      ((ts.isPropertySignature(parent) || ts.isMethodDeclaration(parent)) &&
        parent.name === node) ||
      (ts.isBindingElement(parent) && parent.propertyName === node)
    )
      return;
    else edits.push(replaceNode(source, node, to));
  });
  return edits;
}

/**
 * The line of a node, for the preview.
 * @param source - Parsed file.
 * @param node - The node.
 * @returns Its 1-based line.
 */
export const lineOf = (source: CodeSource, node: ts.Node): number =>
  source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
