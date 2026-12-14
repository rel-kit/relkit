/**
 * Rule `service-name-lists` (design D7): a service with member maps moves to the name form as a
 * whole. Its maps become name lists, each member file gets the `id` its name needs (a durable kind
 * keeps its stored ID), and handle paths keyed by a member key that differs from the word are
 * rewritten. `named-exports` and `id-word` treat the service as the name form in the same run.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applied,
  applyTextEdits,
  findingAt,
  insertFirst,
  objectProperty,
  replaceNode,
  walk,
  type TextEdit,
} from "../code-edits.js";
import type { CodeFinding, CodeRule, CodeRuleContext } from "../code-migration.types.js";
import { descriptorExport, optionsIndex } from "./named-exports-source.js";
import { MAPS, serviceListsPlan, type ServiceListPlan } from "./service-name-lists-plan.js";

const RULE = "service-name-lists";

export const serviceNameListsRule: CodeRule = {
  id: RULE,
  summary: "List each service's members by name instead of mapping them by key",
  guide: "service-name-lists",
  appliesTo: (path) => /^src\/.*\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    const plan = serviceListsPlan(context);
    if (plan.services.size === 0) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    const service = plan.services.get(file.path);
    if (service !== undefined) serviceEdits(source, service, edits, findings);
    const id = plan.ids.get(file.path);
    if (id !== undefined) idEdits(source, id, edits, findings);
    pathEdits(source, context, edits, findings);
    return { text: applyTextEdits(file.text, edits), findings };
  },
};

/** Turns a service's maps into lists and drops the imports only the maps used. */
function serviceEdits(
  source: CodeSource,
  plan: ServiceListPlan,
  edits: TextEdit[],
  findings: CodeFinding[],
): void {
  const call = descriptorExport(source)?.call;
  const options = call?.arguments[0];
  if (call === undefined || options === undefined || !ts.isObjectLiteralExpression(options)) return;
  if (plan.blocked !== undefined) {
    findings.push(findingAt(source, call, RULE, `The member maps stay. ${plan.blocked}`));
    return;
  }
  const bindings = new Set<string>();
  for (const [key, members] of Object.entries(plan.lists)) {
    const property = objectProperty(options, key);
    if (property === undefined || !ts.isPropertyAssignment(property)) continue;
    const names = (members ?? []).map(({ name }) => JSON.stringify(name));
    edits.push(replaceNode(source, property.initializer, `[${names.join(", ")}]`));
    for (const member of members ?? []) bindings.add(member.binding);
  }
  edits.push(...importRemovals(source, bindings, [options]));
  const moved = plan.moves.map(([before, after]) => `${before} becomes ${after}`);
  findings.push(
    applied(
      findingAt(
        source,
        call,
        RULE,
        moved.length === 0
          ? "Listed the members by name; every stored ID stays the same."
          : `Listed the members by name. These stored IDs change in spelling: ${moved.join(", ")}.`,
      ),
    ),
  );
}

/** Writes the `id` a member file needs. */
function idEdits(source: CodeSource, id: string, edits: TextEdit[], findings: CodeFinding[]) {
  const found = descriptorExport(source);
  if (found === undefined) return;
  const index = optionsIndex(found.factory);
  const options = found.call.arguments[index];
  const value = found.call.arguments[0];
  if (options === undefined && index === 1 && value !== undefined) {
    // A prompt or constants without options gains them after its value.
    const end = value.getEnd();
    edits.push({ start: end, end, text: `, { id: ${JSON.stringify(id)} }` });
  } else if (options === undefined || !ts.isObjectLiteralExpression(options)) return;
  else if (objectProperty(options, "id") !== undefined) return;
  else edits.push(insertFirst(source, options, `id: ${JSON.stringify(id)}`));
  findings.push(
    applied(
      findingAt(
        source,
        found.call,
        RULE,
        id.includes(".")
          ? `Wrote id "${id}", so its stored ID stays the same in the name form.`
          : `Wrote id "${id}": its member key, so its name and client path stay the same.`,
      ),
    ),
  );
}

/** Rewrites `<map>.<service>.<key>` where the key differs from the word; lists computed paths. */
function pathEdits(
  source: CodeSource,
  context: CodeRuleContext,
  edits: TextEdit[],
  findings: CodeFinding[],
): void {
  const { paths, services } = serviceListsPlan(context);
  const converted = new Set(
    [...services.values()].flatMap(({ service, blocked }) =>
      blocked === undefined ? [service] : [],
    ),
  );
  const mapOf = (node: ts.Expression) =>
    ts.isPropertyAccessExpression(node) && node.name.text in MAPS ? node.name.text : undefined;
  walk(source, (node) => {
    if (ts.isPropertyAccessExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const map = mapOf(node.expression.expression);
      const word =
        map === undefined
          ? undefined
          : paths.get(`${map}.${node.expression.name.text}.${node.name.text}`);
      if (word !== undefined) edits.push(replaceNode(source, node.name, word));
    } else if (
      ts.isElementAccessExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      const map = mapOf(node.expression.expression);
      if (map !== undefined && converted.has(node.expression.name.text))
        findings.push(
          findingAt(
            source,
            node,
            RULE,
            `This ${map} path is computed, so relkit migrate cannot rewrite it. A list service's paths use the word of each name.`,
          ),
        );
    }
  });
}

/**
 * Removes import specifiers of bindings nothing outside the given nodes uses.
 * @param source - Parsed file.
 * @param bindings - Bindings the nodes use.
 * @param within - The nodes, such as the maps being replaced.
 * @returns The edits.
 */
export function importRemovals(
  source: CodeSource,
  bindings: ReadonlySet<string>,
  within: readonly ts.Node[],
): TextEdit[] {
  const used = new Set<string>();
  walk(source, (node) => {
    if (!ts.isIdentifier(node) || !bindings.has(node.text)) return;
    // A property name such as `context.cache.prices` is not a use of the binding `prices`.
    if (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) return;
    const inMaps = within.some(
      (node_) => node.getStart(source) >= node_.getStart(source) && node.end <= node_.end,
    );
    const inImport = ts.isImportSpecifier(node.parent) || ts.isImportClause(node.parent);
    if (!inMaps && !inImport) used.add(node.text);
  });
  const unused = (name: string) => bindings.has(name) && !used.has(name);
  return source.statements.flatMap((statement) => {
    const clause = ts.isImportDeclaration(statement) ? statement.importClause : undefined;
    if (clause === undefined || clause.isTypeOnly) return [];
    const named =
      clause.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings)
        ? clause.namedBindings.elements
        : [];
    const keptNamed = named.filter((element) => !unused(element.name.text));
    const keptDefault = clause.name !== undefined && !unused(clause.name.text);
    if (keptNamed.length === named.length && (clause.name === undefined || keptDefault)) return [];
    if (
      keptNamed.length === 0 &&
      !keptDefault &&
      clause.namedBindings?.kind !== ts.SyntaxKind.NamespaceImport
    ) {
      const end = source.text[statement.end] === "\n" ? statement.end + 1 : statement.end;
      return [{ start: statement.getStart(source), end, text: "" }];
    }
    // A namespace import is never one of the bindings, so it stays: `import d, * as ns` keeps `* as ns`.
    const namespace =
      clause.namedBindings !== undefined && ts.isNamespaceImport(clause.namedBindings)
        ? [clause.namedBindings.getText(source)]
        : [];
    const parts = [
      ...(keptDefault ? [clause.name!.text] : []),
      ...namespace,
      ...(keptNamed.length === 0
        ? []
        : [`{ ${keptNamed.map((e) => e.getText(source)).join(", ")} }`]),
    ];
    return [replaceNode(source, clause, parts.join(", "))];
  });
}
