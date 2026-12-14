/**
 * `RELKIT_DEPRECATED_ERROR_INSTANCES` (design D11, D17), read from a handler's syntax: a function, task
 * or event-function handler that builds a listed error with `new` or raises one with the `fail` helper.
 * Reported once per place by `relkit check`, at the level of `check.deprecated`; the running
 * application prints nothing.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";
import { calledFactory } from "./factory-names.js";
import { handlerOf } from "./handler-paths.js";

const HANDLERS = new Set(["defineFunction", "defineEventFunction", "defineTask"]);
const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#context-fail";
const SUGGESTION = `Run relkit migrate: rule context-fail rewrites the calls it can follow. See ${GUIDE}.`;

/**
 * Finds the error instances and `fail` helper calls in the handlers of one file.
 * @param authored - File and its resolved imports.
 * @param sources - Every authored file.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per place.
 */
export function errorInstanceFindings(
  authored: AuthoredSource,
  sources: AuthoredSources,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const helpers = failHelpers(source);
  const found: Diagnostic[] = [];
  const report = (node: ts.Node, message: string): void => {
    const point = source.getLineAndCharacterOfPosition(node.getStart(source));
    found.push(
      createDiagnostic(
        {
          code: NORMALIZE_CODES.errorInstances,
          severity: "warning",
          message,
          suggestion: SUGGESTION,
          file: source.fileName,
          line: point.line + 1,
          column: point.character + 1,
        },
        { projectRoot },
      ),
    );
  };
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      HANDLERS.has(calledFactory(node.expression, authored, sources))
    ) {
      const options = node.arguments[0] && unwrap(node.arguments[0]);
      if (options !== undefined && ts.isObjectLiteralExpression(options))
        definitionFindings(options, helpers, report);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The local names of RelKit's `fail` helper in a file. */
function failHelpers(source: ts.SourceFile): ReadonlySet<string> {
  const names = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const module = statement.moduleSpecifier.text;
    if (module !== "relkit" && !module.startsWith("relkit/")) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements)
      if ((element.propertyName ?? element.name).text === "fail") names.add(element.name.text);
  }
  return names;
}

/** The errors a definition lists by import: identifiers, and `.name` for a namespace member. */
function listedErrors(options: ts.ObjectLiteralExpression): ReadonlySet<string> {
  const value = field(options, "errors");
  const list = value === undefined ? undefined : unwrap(value);
  if (list === undefined || !ts.isArrayLiteralExpression(list)) return new Set();
  return new Set(list.elements.flatMap((element) => errorKey(unwrap(element)) ?? []));
}

function errorKey(expression: ts.Expression): string | undefined {
  if (ts.isIdentifier(expression)) return expression.text;
  return ts.isPropertyAccessExpression(expression) ? `.${expression.name.text}` : undefined;
}

/**
 * Reports each `new <listed error>(...)` and each `fail(...)` call in a definition's handler.
 * @param options - The definition's options.
 * @param helpers - Local names of the `fail` helper.
 * @param report - Where findings go.
 */
function definitionFindings(
  options: ts.ObjectLiteralExpression,
  helpers: ReadonlySet<string>,
  report: (node: ts.Node, message: string) => void,
): void {
  const handler = handlerOf(options);
  if (handler === undefined || !("body" in handler) || handler.body === undefined) return;
  const listed = listedErrors(options);
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node)) {
      const key = errorKey(unwrap(node.expression));
      if (key !== undefined && listed.has(key))
        report(
          node,
          `This handler builds the declared error ${node.expression.getText()} with \`new\`. List the error by name in \`errors\` and write \`return context.fail(name, data)\`.`,
        );
    }
    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression);
      if (ts.isIdentifier(callee) && helpers.has(callee.text))
        report(
          node,
          "This handler raises a declared error with the `fail` helper. List the error by name in `errors` and write `return context.fail(name, data)`.",
        );
    }
    ts.forEachChild(node, visit);
  };
  visit(handler.body);
}
