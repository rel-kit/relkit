/**
 * Rule `references-by-name` (design D10): a reference written as an imported descriptor where a name
 * now goes is written as the name. That is a job's `task`, a tool's `target`, an agent's `tools`, a
 * route rate limit's `store` and the first argument of `http.transform`; a tool file written as
 * `fn.asTool({ id, … })` becomes `defineTool({ target, id, … })`. Imports only those references used
 * go. A declared error list is rule `context-fail`'s. What the rule cannot name stays, with a finding,
 * and so does every reference outside `src` or in a file imported from outside it, where a direct test
 * may load no manifest to resolve a name.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applied,
  applyTextEdits,
  findingAt,
  objectProperty,
  replaceNode,
  walk,
  type TextEdit,
} from "../code-edits.js";
import type { CodeFinding, CodeRule, CodeRuleContext } from "../code-migration.types.js";
import { relkitLocalsOf } from "./rule-support.js";
import { resolveSource } from "./descriptor-bindings.js";
import { importRemovals } from "./service-name-lists.js";
import { nameOfReference, unwrap } from "./reference-names.js";
import {
  asToolEdits,
  rateLimitStores,
  transformCalls,
  type Site,
} from "./references-by-name-sites.js";

const RULE = "references-by-name";

/** The option of each definition that takes a name, and the service list a member is read from. */
const OPTIONS = [
  ["Job", "task", "tasks"],
  ["Tool", "target", "functions"],
  ["Agent", "tools", "tools"],
] as const;

export const referencesByNameRule: CodeRule = {
  id: RULE,
  summary: "Write a task, tool target, tool list, rate-limit store or transform by name",
  guide: "references-by-name",
  appliesTo: (path) =>
    /\.[cm]?[jt]sx?$/.test(path) &&
    !/\.d\.[cm]?ts$/.test(path) &&
    !/^(?:node_modules|dist|\.relkit)\//.test(path),
  apply: (file, context) => {
    if (!/\b(?:task|target|tools|store|transform|asTool)\b/.test(file.text))
      return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const sites: Site[] = [
      ...optionSites(source),
      ...rateLimitStores(source),
      ...transformCalls(source),
    ];
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    const wrote: { readonly node: ts.Node; readonly message: string }[] = [];
    // Only the replaced references: an import read anywhere else, a reference that stays included, stays.
    const replaced: ts.Node[] = [];
    for (const site of sites) {
      const written = writeNames(source, site, context);
      if ("reason" in written) {
        findings.push(
          findingAt(source, written.node, RULE, `This reference stays. ${written.reason}`),
        );
        continue;
      }
      if (written.edits.length === 0) continue;
      edits.push(...written.edits);
      replaced.push(site.node);
      wrote.push({ node: site.node, message: `Wrote the name: ${written.names.join(", ")}.` });
    }
    const tools = asToolEdits(source, context);
    edits.push(...tools.edits);
    findings.push(...tools.left.map(({ node, message }) => findingAt(source, node, RULE, message)));
    const message = "Wrote the tool with defineTool and its function's name.";
    wrote.push(...tools.done.map((node) => ({ node, message })));
    if (wrote.length === 0) return { text: file.text, findings };
    // A name resolves once the application's manifest is bound, which a direct test may never
    // load, so outside src, and in a file such a test imports, the rule only lists the references.
    const kept = keptReason(file.path, context);
    if (kept !== undefined)
      return {
        text: file.text,
        findings: [...findings, ...wrote.map(({ node }) => findingAt(source, node, RULE, kept))],
      };
    findings.push(
      ...wrote.map(({ node, message }) => applied(findingAt(source, node, RULE, message))),
    );
    const within = [...replaced, ...tools.within];
    edits.push(...importRemovals(source, identifiersIn(within), within), ...tools.imports);
    return { text: applyTextEdits(file.text, edits), findings };
  },
};

const KEPT =
  "This reference stays: a name resolves once the application's manifest is bound, which a direct test may not load.";

/**
 * Why a file keeps its references: it is outside `src`, or a file outside `src` imports it directly.
 * @param path - The file.
 * @param context - Rule context with every source.
 * @returns The finding's message, or undefined when the rule writes the names.
 */
function keptReason(path: string, context: CodeRuleContext): string | undefined {
  if (!path.startsWith("src/"))
    return `${KEPT} Write the name where the test starts the application.`;
  const importer = directImporters(context).get(path);
  return importer === undefined
    ? undefined
    : `${KEPT} ${importer} imports this file; write the name once it starts the application.`;
}

const importers = new WeakMap<ReadonlyMap<string, string>, ReadonlyMap<string, string>>();

/** The first file outside `src` that imports each `src` file, such as a test. */
function directImporters(context: CodeRuleContext): ReadonlyMap<string, string> {
  const cached = importers.get(context.sources);
  if (cached !== undefined) return cached;
  const found = new Map<string, string>();
  for (const [file, text] of context.sources) {
    if (file.startsWith("src/") || !/\.[cm]?[jt]sx?$/.test(file) || !/src\/|@app\//.test(text))
      continue;
    for (const match of text.matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
      const target = resolveSource(context, file, match[1]!);
      if (target?.startsWith("src/") === true && !found.has(target)) found.set(target, file);
    }
  }
  importers.set(context.sources, found);
  return found;
}

/** The options of `defineJob`, `defineTool` and `defineAgent` (and their Effect forms) not written as names. */
function optionSites(source: CodeSource): Site[] {
  const sites: Site[] = [];
  for (const [kind, option, list] of OPTIONS) {
    const locals = relkitLocalsOf(source, [`define${kind}`, `define${kind}Effect`]);
    if (locals.size === 0) continue;
    walk(source, (node) => {
      if (
        !ts.isCallExpression(node) ||
        !ts.isIdentifier(node.expression) ||
        !locals.has(node.expression.text)
      )
        return;
      const options = node.arguments[0] === undefined ? undefined : unwrap(node.arguments[0]);
      const property =
        options !== undefined && ts.isObjectLiteralExpression(options)
          ? objectProperty(options, option)
          : undefined;
      if (property === undefined) return;
      // A shorthand `{ task }` is the binding itself; its edit writes `task: "<name>"`.
      sites.push({
        node: ts.isPropertyAssignment(property) ? property.initializer : property.name,
        list,
      });
    });
  }
  return sites;
}

/**
 * The edits that write one reference as names: a name, or a list of names.
 * @param source - The file.
 * @param site - The reference.
 * @param context - Rule context, to name descriptors.
 * @returns The edits and names (none when it is already names), or why it stays.
 */
function writeNames(
  source: CodeSource,
  site: Site,
  context: CodeRuleContext,
):
  | { readonly edits: TextEdit[]; readonly names: string[] }
  | { readonly node: ts.Node; readonly reason: string } {
  if (site.name !== undefined)
    return {
      edits: [replaceNode(source, site.node, JSON.stringify(site.name))],
      names: [site.name],
    };
  const value = unwrap(site.node);
  const entries = ts.isArrayLiteralExpression(value) ? [...value.elements] : [value];
  const edits: TextEdit[] = [];
  const names: string[] = [];
  for (const entry of entries) {
    if (ts.isStringLiteralLike(entry)) continue;
    if (ts.isSpreadElement(entry))
      return { node: entry, reason: "A spread list cannot be named entry by entry." };
    const named = nameOfReference(source, entry, context, site.list);
    if (!("name" in named)) return { node: entry, reason: named.reason };
    const literal = JSON.stringify(named.name);
    edits.push(
      ts.isShorthandPropertyAssignment(entry.parent)
        ? replaceNode(source, entry.parent, `${entry.parent.name.text}: ${literal}`)
        : replaceNode(source, entry, literal),
    );
    names.push(named.name);
  }
  return { edits, names };
}

/** Every identifier inside the replaced nodes: the imports they may have been the last use of. */
function identifiersIn(nodes: readonly ts.Node[]): Set<string> {
  const names = new Set<string>();
  for (const node of nodes)
    walk(node, (child) => void (ts.isIdentifier(child) && names.add(child.text)));
  return names;
}
