/**
 * Shared pieces of the deprecations `relkit check` reads from syntax (design D17): the warning at a
 * node, and whether an expression is written as names. The rules that use them report at the level
 * of `check.deprecated`; the running application prints nothing.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { unwrap } from "../event-source-diagnostics-support.js";

/** What one syntax deprecation says. */
export interface SyntaxDeprecation {
  readonly code: string;
  readonly message: string;
  readonly suggestion: string;
}

/**
 * Builds the warning of a deprecated form at a node.
 * @param source - File that holds the node.
 * @param node - Place the warning points at.
 * @param deprecation - Code, message and suggestion.
 * @param projectRoot - Absolute project root for the portable file path.
 * @returns One warning.
 */
export function syntaxWarning(
  source: ts.SourceFile,
  node: ts.Node,
  deprecation: SyntaxDeprecation,
  projectRoot: string,
): Diagnostic {
  const point = source.getLineAndCharacterOfPosition(node.getStart(source));
  return createDiagnostic(
    {
      ...deprecation,
      severity: "warning",
      file: source.fileName,
      line: point.line + 1,
      column: point.character + 1,
    },
    { projectRoot },
  );
}

/**
 * True when an expression is written as names: a string, a list of strings, or a top-level `const`
 * of the same file that holds one. Anything else, an imported binding included, is a reference.
 * @param expression - Option value as written.
 * @param source - File that holds it, for its top-level constants.
 * @returns Whether the value names what it refers to.
 */
export function writtenAsNames(expression: ts.Expression, source: ts.SourceFile): boolean {
  return namesOnly(expression, source, new Set());
}

function namesOnly(expression: ts.Expression, source: ts.SourceFile, seen: Set<string>): boolean {
  const value = unwrap(expression);
  if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) return true;
  if (ts.isArrayLiteralExpression(value))
    return value.elements.every((element) =>
      namesOnly(ts.isSpreadElement(element) ? element.expression : element, source, seen),
    );
  if (!ts.isIdentifier(value) || seen.has(value.text)) return false;
  // A local constant is followed once, so `const tools = ["orders.lookupOrder"] as const` is names.
  seen.add(value.text);
  const initializer = localConstant(source, value.text);
  return initializer !== undefined && namesOnly(initializer, source, seen);
}

/** The initializer of a top-level `const` of the file, by name. */
function localConstant(source: ts.SourceFile, name: string): ts.Expression | undefined {
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if ((statement.declarationList.flags & ts.NodeFlags.Const) === 0) continue;
    for (const declaration of statement.declarationList.declarations)
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name)
        return declaration.initializer;
  }
  return undefined;
}
