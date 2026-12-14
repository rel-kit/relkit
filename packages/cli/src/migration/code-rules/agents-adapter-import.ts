/**
 * Rule `agents-adapter-import` (design D20): the per-file `relkit/agents/<file>` paths that only the
 * agent integrations imported re-export from `relkit/agents/adapter`, which exports every name they
 * did. Each specifier naming one, in an import, a named `export … from`, an `import()` call or an
 * `import("…")` type, becomes `relkit/agents/adapter`, and the file's plain named imports of the
 * adapter are merged (`agents-adapter-merge.ts`). Two forms stay as they are, each with a finding:
 * `export * from` (the adapter exports more names, so the re-export would grow) and a test mock such
 * as `vi.mock("relkit/agents/approval")` (a mock of the adapter replaces names the path never had).
 * A second run changes nothing and reports the same findings.
 */
import {
  AGENTS_ADAPTER,
  AGENT_SUBPATHS,
  agentSubpathLiterals,
} from "../../compiler/check-probes/agent-subpath-deprecation.js";
import { applyTextEdits, findingAt, walk } from "../code-edits.js";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import type { CodeFinding, CodeRule } from "../code-migration.types.js";
import { mergeAdapterImports } from "./agents-adapter-merge.js";

const ID = "agents-adapter-import";

/** Test runners whose module mocks name a path as their first argument. */
const MOCK_RUNNERS: ReadonlySet<string> = new Set(["vi", "jest"]);

export const agentsAdapterImportRule: CodeRule = {
  id: ID,
  summary: "Import the agent integration APIs from relkit/agents/adapter",
  guide: "agents-adapter-import",
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file) => {
    if (!file.text.includes("relkit/agents/")) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const findings: CodeFinding[] = [...mockFindings(source)];
    const rewrite = agentSubpathLiterals(source).filter((literal) => {
      if (!ts.isExportDeclaration(literal.parent) || isNamedExport(literal.parent)) return true;
      findings.push(findingAt(source, literal.parent, ID, starExportMessage(literal.text)));
      return false;
    });
    if (rewrite.length === 0) return { text: file.text, findings };
    const rewritten = applyTextEdits(
      file.text,
      rewrite.map((literal) => ({
        start: literal.getStart(source) + 1,
        end: literal.getEnd() - 1,
        text: AGENTS_ADAPTER,
      })),
    );
    return { text: mergeAdapterImports(parseCodeSource(file.path, rewritten)), findings };
  },
};

/**
 * Tells whether a re-export lists its names, so pointing it at the adapter exports the same ones.
 * @param declaration - An `export … from` declaration.
 * @returns True for `export { … } from`; false for `export * from` and `export * as name from`.
 */
function isNamedExport(declaration: ts.ExportDeclaration): boolean {
  return declaration.exportClause !== undefined && ts.isNamedExports(declaration.exportClause);
}

/**
 * Finds the test mocks of a deprecated path: `vi.mock`, `vi.doMock`, `jest.mock` and the like.
 * @param source - Parsed file.
 * @returns One finding per mock.
 */
function mockFindings(source: CodeSource): CodeFinding[] {
  const findings: CodeFinding[] = [];
  walk(source, (node) => {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
    const runner = node.expression.expression;
    if (!ts.isIdentifier(runner) || !MOCK_RUNNERS.has(runner.text)) return;
    const path = node.arguments[0];
    if (path === undefined || !ts.isStringLiteralLike(path) || !AGENT_SUBPATHS.has(path.text))
      return;
    const call = `${runner.text}.${node.expression.name.text}`;
    findings.push(findingAt(source, node, ID, mockMessage(call, path.text)));
  });
  return findings;
}

/**
 * Says why an `export *` of a deprecated path was kept.
 * @param path - The deprecated path.
 * @returns The finding's message.
 */
function starExportMessage(path: string): string {
  return `export * from "${path}" was kept: ${AGENTS_ADAPTER} exports more names. List the names to re-export from ${AGENTS_ADAPTER}.`;
}

/**
 * Says why a test mock of a deprecated path was kept.
 * @param call - The mock call, such as `vi.mock`.
 * @param path - The deprecated path.
 * @returns The finding's message.
 */
function mockMessage(call: string, path: string): string {
  return `${call}("${path}") was kept: the code under test now imports ${AGENTS_ADAPTER}. Mock ${AGENTS_ADAPTER} instead and keep its other exports.`;
}
