/**
 * `RELKIT_DEPRECATED_AGENT_MODEL` (design D24), read from syntax: a `defineAgent` call whose
 * `model` is a string and that names no `connection`, the earlier selector of a `providers.ai`
 * entry (`"smart"`, `"smart:gpt-5-mini"`). Reported once per call by `relkit check`, at the level
 * of `check.deprecated`; the running application prints nothing and the selector keeps working. A
 * model object or factory is not a string and is not reported.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource } from "./authored-sources.js";
import { syntaxWarning } from "./syntax-deprecation.js";

const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#agent-connection";
const MODULES = new Set(["relkit", "relkit/agents"]);

/**
 * Finds the agents of one file that select their model with a string `model`.
 * @param authored - File and its resolved imports.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per agent, at its `model`.
 */
export function agentModelFindings(
  authored: AuthoredSource,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const callees = defineAgentLocals(source);
  if (callees.size === 0) return [];
  const found: Diagnostic[] = [];
  const visit = (node: ts.Node): void => {
    const options = agentOptions(node, callees);
    const model = options === undefined ? undefined : property(options, "model");
    if (
      options !== undefined &&
      model !== undefined &&
      property(options, "connection") === undefined
    ) {
      const value = model.initializer;
      if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value))
        found.push(syntaxWarning(source, model, deprecation(value.text), projectRoot));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The warning for one selector, with the `connection` form it becomes. */
function deprecation(selector: string) {
  const [entry, name] = selector.split(":", 2);
  const replacement =
    name === undefined ? `connection: "${entry}"` : `connection: "${entry}", model: "${name}"`;
  return {
    code: NORMALIZE_CODES.agentModel,
    message: `An agent names its providers.ai entry with connection now. Write ${replacement}.`,
    suggestion: `Run relkit migrate: rule agent-connection rewrites it. See ${GUIDE}.`,
  };
}

/**
 * Tells whether the agent's `runtime` is an adapter call given its own `model`, such as
 * `langchain({ model })`; that agent cannot name `connection`, so its selector is not reported.
 * @param options - The `defineAgent` options.
 * @returns True for an adapter call whose options hold `model`.
 */
export function runtimeHasModel(options: ts.ObjectLiteralExpression): boolean {
  const runtime = property(options, "runtime")?.initializer;
  if (runtime === undefined || !ts.isCallExpression(runtime)) return false;
  const adapterOptions = runtime.arguments[0];
  return (
    adapterOptions !== undefined &&
    ts.isObjectLiteralExpression(adapterOptions) &&
    adapterOptions.properties.some(
      (entry) =>
        (ts.isPropertyAssignment(entry) || ts.isShorthandPropertyAssignment(entry)) &&
        ts.isIdentifier(entry.name) &&
        entry.name.text === "model",
    )
  );
}

function defineAgentLocals(source: ts.SourceFile): ReadonlySet<string> {
  const locals = new Set<string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    if (!MODULES.has(statement.moduleSpecifier.text)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const specifier of bindings.elements)
      if ((specifier.propertyName ?? specifier.name).text === "defineAgent")
        locals.add(specifier.name.text);
  }
  return locals;
}

function agentOptions(
  node: ts.Node,
  callees: ReadonlySet<string>,
): ts.ObjectLiteralExpression | undefined {
  if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return undefined;
  if (!callees.has(node.expression.text)) return undefined;
  const options = node.arguments[0];
  return options !== undefined && ts.isObjectLiteralExpression(options) ? options : undefined;
}

function property(
  object: ts.ObjectLiteralExpression,
  name: string,
): ts.PropertyAssignment | undefined {
  return object.properties.find(
    (entry): entry is ts.PropertyAssignment =>
      ts.isPropertyAssignment(entry) &&
      (ts.isIdentifier(entry.name) || ts.isStringLiteral(entry.name)) &&
      entry.name.text === name,
  );
}
