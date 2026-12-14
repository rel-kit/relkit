/**
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS` (design D20), read from syntax: a module specifier naming one of
 * the per-file `relkit/agents/<file>` paths that only the agent integrations imported, in an import,
 * an `export … from`, an `import()` call or an `import("…")` type. Those paths re-export from
 * `relkit/agents/adapter` now. Reported once per specifier by `relkit check`, at the level of
 * `check.deprecated`; the running application prints nothing and the path keeps working. Rule
 * `agents-adapter-import` reads the same specifiers through {@link agentSubpathLiterals}.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource } from "./authored-sources.js";
import { syntaxWarning } from "./syntax-deprecation.js";

/** The entry point that holds what the deprecated paths export. */
export const AGENTS_ADAPTER = "relkit/agents/adapter";

/** The deprecated per-file paths, as module specifiers. */
export const AGENT_SUBPATHS: ReadonlySet<string> = new Set(
  [
    "agent-client",
    "agent-telemetry",
    "agent-validation",
    "agent-validation-schema",
    "agent-validation-value",
    "approval",
    "capture-policy",
    "client-contract-schema.types",
    "define-agent-error",
    "define-agent-limits",
    "define-agent-support",
    "generated-function",
    "model-selection",
    "observability",
    "runtime-events",
    "state.types",
  ].map((file) => `relkit/agents/${file}`),
);

const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#agents-adapter-import";

/**
 * Finds the module specifiers of one file that name a deprecated agents path.
 * @param source - Parsed file.
 * @returns Each specifier literal, in source order.
 */
export function agentSubpathLiterals(source: ts.SourceFile): readonly ts.StringLiteralLike[] {
  const found: ts.StringLiteralLike[] = [];
  const visit = (node: ts.Node): void => {
    const literal = moduleLiteral(node);
    if (literal !== undefined && AGENT_SUBPATHS.has(literal.text)) found.push(literal);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/**
 * Finds the imports of deprecated agents paths in one file.
 * @param authored - File and its resolved imports.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per specifier.
 */
export function agentSubpathFindings(
  authored: AuthoredSource,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  return agentSubpathLiterals(source).map((literal) =>
    syntaxWarning(
      source,
      literal,
      {
        code: NORMALIZE_CODES.agentSubpaths,
        message: `${literal.text} is deprecated. Import each name from relkit/agents when it exports it, else from ${AGENTS_ADAPTER}.`,
        suggestion: `Or run relkit migrate: rule agents-adapter-import points every import at ${AGENTS_ADAPTER}. See ${GUIDE}.`,
      },
      projectRoot,
    ),
  );
}

/**
 * Reads the module specifier a node names, if it names one as a literal.
 * @param node - Any node.
 * @returns The specifier of an import or export declaration, `import()` call or import type.
 */
function moduleLiteral(node: ts.Node): ts.StringLiteralLike | undefined {
  if (
    (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
    node.moduleSpecifier !== undefined &&
    ts.isStringLiteralLike(node.moduleSpecifier)
  )
    return node.moduleSpecifier;
  if (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword &&
    node.arguments[0] !== undefined &&
    ts.isStringLiteralLike(node.arguments[0])
  )
    return node.arguments[0];
  if (
    ts.isImportTypeNode(node) &&
    ts.isLiteralTypeNode(node.argument) &&
    ts.isStringLiteralLike(node.argument.literal)
  )
    return node.argument.literal;
  return undefined;
}
