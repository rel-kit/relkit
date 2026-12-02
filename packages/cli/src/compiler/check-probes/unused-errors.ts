/**
 * The opt-in `check.unusedErrors` rule, from syntax: reports a declared error that a function's
 * handler never names. The type checker would also follow one error through two different names.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";
import { calledFactory } from "./factory-names.js";

/**
 * Finds declared errors that a function's handler never mentions.
 * @param authored - File and its resolved imports.
 * @param sources - Every authored file.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per unused declared error.
 */
export function unusedErrorFindings(
  authored: AuthoredSource,
  sources: AuthoredSources,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const diagnostics: Diagnostic[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const options = node.arguments[0] && unwrap(node.arguments[0]);
      if (
        options !== undefined &&
        ts.isObjectLiteralExpression(options) &&
        ["defineFunction", "defineEventFunction"].includes(
          calledFactory(node.expression, authored, sources),
        )
      )
        for (const element of unused(options))
          diagnostics.push(diagnostic(options, element, source, projectRoot));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return diagnostics;
}

/** Declared errors whose name the handler does not contain. */
function unused(options: ts.ObjectLiteralExpression): readonly ts.Expression[] {
  const errors = field(options, "errors");
  const handler = field(options, "handler");
  if (errors === undefined || handler === undefined) return [];
  const list = unwrap(errors);
  if (!ts.isArrayLiteralExpression(list)) return [];
  const mentioned = new Set<string>();
  const collect = (node: ts.Node): void => {
    // A property name in the handler is not a mention, except of an error read from a namespace.
    const selects = ts.isPropertyAccessExpression(node.parent) && node.parent.name === node;
    if (ts.isIdentifier(node)) mentioned.add(selects ? `.${node.text}` : node.text);
    ts.forEachChild(node, collect);
  };
  collect(handler);
  return list.elements.filter((element) => {
    const name = errorName(unwrap(element));
    return name !== undefined && !mentioned.has(name);
  });
}

function errorName(element: ts.Expression): string | undefined {
  if (ts.isIdentifier(element)) return element.text;
  return ts.isPropertyAccessExpression(element) ? `.${element.name.text}` : undefined;
}

function diagnostic(
  options: ts.ObjectLiteralExpression,
  element: ts.Expression,
  source: ts.SourceFile,
  projectRoot: string,
): Diagnostic {
  const point = source.getLineAndCharacterOfPosition(element.getStart(source));
  const id = field(options, "id")?.getText(source) ?? "function";
  return createDiagnostic(
    {
      code: NORMALIZE_CODES.unusedError,
      severity: "warning",
      message: `Function ${id} declares error ${element.getText(source)}, but its handler never raises it.`,
      suggestion:
        "Throw or return the error from the handler, or remove it from the function's errors.",
      file: source.fileName,
      line: point.line + 1,
      column: point.character + 1,
    },
    { projectRoot },
  );
}
