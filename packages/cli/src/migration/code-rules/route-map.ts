/**
 * Rule `route-map` (design D8): a route file's `defineRoute` exports, or its `defineServiceRoutes`
 * map, become one `export const routes = defineRoutes({ … })` map. Each method moves with its
 * options; a function route names its target, a raw route keeps its handler and `dependencies`, and
 * every route ID stays the same. A file the rule cannot move as a whole stays, and the finding says
 * why: a file has `routes` or named methods, never both.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applied,
  applyTextEdits,
  findingAt,
  replaceNode,
  walk,
  type TextEdit,
} from "../code-edits.js";
import type { CodeFinding, CodeRule, CodeRuleContext } from "../code-migration.types.js";
import { relkitLocals } from "./rule-support.js";
import { deriver, effectCalls, routeEntry, serviceMapEdits } from "./route-map-entries.js";
import { routeFactoryImports } from "./route-map-imports.js";

const RULE = "route-map";

export const routeMapRule: CodeRule = {
  id: RULE,
  summary: "Export one defineRoutes map instead of defineRoute exports or defineServiceRoutes",
  guide: "route-map",
  appliesTo: (path) => /^src\/routes\/(?:.+\/)?route\.[cm]?[jt]sx?$/.test(path),
  apply: (file, context) => {
    if (!/\bdefine(?:Route|ServiceRoutes)(?:Effect)?\b/.test(file.text))
      return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const findings: CodeFinding[] = effectCalls(source).map((call) =>
      findingAt(
        source,
        call,
        RULE,
        "This route stays: write it with defineRoutesEffect by hand, with function names.",
      ),
    );
    const factories = new Set([
      ...relkitLocals(source, "defineRoute"),
      ...relkitLocals(source, "defineServiceRoutes"),
    ]);
    if (factories.size === 0) return { text: file.text, findings };
    const planned = planFile(source, factories, context);
    if ("reason" in planned) {
      const message = `The routes stay. ${planned.reason}`;
      return {
        text: file.text,
        findings: [...findings, findingAt(source, planned.node, RULE, message)],
      };
    }
    if (planned.edits.length === 0) return { text: file.text, findings };
    const bindings = new Set<string>();
    for (const node of planned.within)
      walk(node, (child) => void (ts.isIdentifier(child) && bindings.add(child.text)));
    const imports = routeFactoryImports(source, factories, bindings, planned.within);
    findings.push(applied(findingAt(source, planned.at, RULE, planned.summary)));
    for (const { node, message } of planned.notes)
      findings.push(findingAt(source, node, RULE, message));
    return { text: applyTextEdits(file.text, [...planned.edits, ...imports]), findings };
  },
};

/** What one file gets, or the node the rule stopped at and why. */
type FilePlan =
  | {
      readonly edits: readonly TextEdit[];
      /** The nodes the rule replaced, whose reads of an import no longer count. */
      readonly within: readonly ts.Node[];
      readonly at: ts.Node;
      readonly summary: string;
      readonly notes: readonly { readonly node: ts.Node; readonly message: string }[];
    }
  | { readonly node: ts.Node; readonly reason: string };

/** One `export const <METHOD> = defineRoute({ … })` statement. */
interface MethodExport {
  readonly statement: ts.VariableStatement;
  readonly method: string;
  readonly options: ts.ObjectLiteralExpression;
}

/**
 * Plans one route file: its method exports, or its one service map, and nothing else.
 * @param source - The route file.
 * @param factories - Local names of `defineRoute` and `defineServiceRoutes`.
 * @param context - Rule context, to name targets.
 * @returns The edits, or why the file stays.
 */
function planFile(
  source: CodeSource,
  factories: ReadonlySet<string>,
  context: CodeRuleContext,
): FilePlan {
  const calls: ts.CallExpression[] = [];
  walk(source, (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      factories.has(node.expression.text)
    )
      calls.push(node);
  });
  const derive = deriver(source.fileName);
  const methods = calls.map((call) => methodExport(call));
  const map = calls.length === 1 ? serviceMap(calls[0]!) : undefined;
  if (map !== undefined) {
    const planned = serviceMapEdits(source, map.service, map.options, derive, context);
    if ("reason" in planned) return planned;
    const call = calls[0]!;
    const edits: TextEdit[] = [
      ...planned.edits,
      replaceNode(source, call.expression, "defineRoutes"),
      {
        start: call.arguments[0]!.getStart(source),
        end: call.arguments[1]!.getStart(source),
        text: "",
      },
    ];
    if (ts.isExportAssignment(call.parent))
      edits.push({
        start: call.parent.getStart(source),
        end: call.getStart(source),
        text: "export const routes = ",
      });
    const summary = "Wrote the service's routes as one defineRoutes map with function names.";
    return { edits, within: [call.arguments[0]!, call.expression], at: call, summary, notes: [] };
  }
  const unread = calls.findIndex((_, index) => methods[index] === undefined);
  if (unread >= 0)
    return {
      node: calls[unread]!,
      reason: "This call is not an exported method or a routes map the rule can move.",
    };
  return mapOfMethods(source, methods as MethodExport[], derive, context);
}

/** Writes the method exports as one map in place of the last of them. */
function mapOfMethods(
  source: CodeSource,
  methods: readonly MethodExport[],
  derive: (method: string) => string | undefined,
  context: CodeRuleContext,
): FilePlan {
  const entries: string[] = [];
  const within: ts.Node[] = [];
  const notes: { node: ts.Node; message: string }[] = [];
  // With one method a comment stays above the map; with more, each moves above its entry.
  const several = methods.length > 1;
  for (const { statement, method, options } of methods) {
    const entry = routeEntry(source, options, method, derive(method), context);
    if ("reason" in entry) return entry;
    within.push(...entry.replaced, (options.parent as ts.CallExpression).expression);
    notes.push(...entry.notes);
    const comments = several ? leadingComments(source, statement) : "";
    entries.push(`${comments}  ${method}: ${indent(entry.text)},\n`);
  }
  const last = methods.at(-1)!.statement;
  // A moved statement goes with the blank lines after it, so the map sits where the last one was.
  const edits: TextEdit[] = methods.slice(0, -1).map(({ statement }) => ({
    start: commentStart(source, statement),
    end: statement.end + (/^\s*/.exec(source.text.slice(statement.end))?.[0].length ?? 0),
    text: "",
  }));
  edits.push({
    start: several ? commentStart(source, last) : last.getStart(source),
    end: last.end,
    text: `export const routes = defineRoutes({\n${entries.join("")}});`,
  });
  const names = methods.map(({ method }) => method).join(", ");
  return {
    edits,
    within,
    at: methods[0]!.statement,
    notes,
    summary: `Moved ${names} into one defineRoutes map; every route ID stays the same.`,
  };
}

/** The method export a call is the whole initializer of. */
function methodExport(call: ts.CallExpression): MethodExport | undefined {
  const declaration = call.parent;
  const list = declaration?.parent;
  const statement = list?.parent;
  const options = call.arguments[0];
  if (
    !ts.isVariableDeclaration(declaration) ||
    !ts.isIdentifier(declaration.name) ||
    !ts.isVariableDeclarationList(list) ||
    list.declarations.length !== 1 ||
    !ts.isVariableStatement(statement) ||
    statement.parent !== call.getSourceFile() ||
    !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ||
    call.arguments.length !== 1 ||
    options === undefined ||
    !ts.isObjectLiteralExpression(options) ||
    !/^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|ALL)$/.test(declaration.name.text)
  )
    return undefined;
  return { statement, method: declaration.name.text, options };
}

/** The service and map of `export const routes = defineServiceRoutes(service, { … })` or a default export. */
function serviceMap(call: ts.CallExpression) {
  const [service, options] = call.arguments;
  const parent = call.parent;
  const exported =
    ts.isExportAssignment(parent) ||
    (ts.isVariableDeclaration(parent) &&
      ts.isIdentifier(parent.name) &&
      parent.name.text === "routes" &&
      parent.parent.parent.parent === call.getSourceFile());
  return exported &&
    service !== undefined &&
    ts.isIdentifier(service) &&
    options !== undefined &&
    ts.isObjectLiteralExpression(options)
    ? { service: service.text, options }
    : undefined;
}

/** Where a statement's leading comments, or else the statement, begin. */
function commentStart(source: CodeSource, statement: ts.Statement): number {
  const trivia = source.text.slice(statement.getFullStart(), statement.getStart(source));
  return statement.getFullStart() + (/^\s*/.exec(trivia)?.[0].length ?? 0);
}

/** The comments before a statement, written above its entry in the map. */
function leadingComments(source: CodeSource, statement: ts.Statement): string {
  const text = source.text.slice(statement.getFullStart(), statement.getStart(source)).trim();
  return text === ""
    ? ""
    : `${text
        .split("\n")
        .map((line) => `  ${line.trim()}`)
        .join("\n")}\n`;
}

/** Indents every line after the first by two spaces, unless a template literal spans lines. */
function indent(text: string): string {
  if (/`[^`]*\n[^`]*`/.test(text)) return text;
  return text.replaceAll(/\n(?=[^\n])/g, "\n  ");
}
