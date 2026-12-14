/**
 * Plans rule `dependencies-by-name` for one definition (design D3): the lists its maps become, the
 * handler and hook path edits, and the database, constants and prompts they read ambiently.
 */
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import {
  appendProperty,
  objectProperty,
  propertyName,
  replaceNode,
  type TextEdit,
} from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { contextPath, nameOfBinding, valueNames } from "./dependencies-by-name-names.js";
import { handlerUses, type HandlerUses } from "./dependencies-by-name-paths.js";

/** A definition's plan, or the reads that keep its maps. */
export type Planned =
  | { readonly blocked: readonly { readonly node: ts.Node; readonly message: string }[] }
  | {
      readonly edits: readonly TextEdit[];
      readonly maps: readonly ts.Node[];
      readonly bindings: readonly string[];
      readonly summary: string;
      /** `<kind>.<key>` of each map entry to its name. */
      readonly keyed: ReadonlyMap<string, string>;
    };

type Problem = { readonly node: ts.Node; readonly message: string };
type List = { readonly node?: ts.ArrayLiteralExpression; readonly names: string[] };

/** A definition's `dependencies`, split into maps and lists by kind. */
interface Declared {
  readonly dependencies: ts.ObjectLiteralExpression;
  readonly kinds: ReadonlyMap<string, ts.ObjectLiteralExpression>;
  readonly lists: Map<string, List>;
}

/** What the maps' entries name. */
interface Keyed {
  readonly keyed: Map<string, string>;
  readonly bindings: string[];
  readonly problems: Problem[];
}

/**
 * Plans one definition.
 * @param source - Its file.
 * @param options - Its options object.
 * @param handler - Its handler.
 * @param context - Rule context with every source.
 * @returns The plan; undefined when it has no maps.
 */
export function planDefinition(
  source: CodeSource,
  options: ts.ObjectLiteralExpression,
  handler: ts.FunctionLikeDeclaration,
  context: CodeRuleContext,
): Planned | undefined {
  const declared = readDeclared(options);
  if (declared === undefined || "blocked" in declared) return declared;
  const { dependencies, kinds, lists } = declared;
  const listOf = (kind: string) => lists.get(kind) ?? lists.set(kind, { names: [] }).get(kind)!;
  const { keyed, bindings, problems } = keyMaps(source, kinds, listOf, context);
  const hooked = hooks(options);
  problems.push(...hooked.problems);
  const uses = mergeUses(
    [handler, ...hooked.inline].map((fn) =>
      handlerUses(fn, new Set([...kinds.keys(), "constants", "prompts"])),
    ),
  );
  problems.push(...uses.problems);
  const edits = renameUses({ source, uses, kinds, keyed, listOf, problems, context });
  if (uses.database && !listOf("databases").names.includes("database"))
    listOf("databases").names.unshift("database");
  if (problems.length > 0) return { blocked: problems };
  edits.push(...listEdits(source, dependencies, kinds, lists));
  const summary = [...lists]
    .filter(([, list]) => list.names.length > 0)
    .map(([kind, list]) => `${kind} ${list.names.join(", ")}`)
    .join("; ");
  return { edits, maps: [...kinds.values()], bindings, summary, keyed };
}

/** Reads `dependencies`; undefined without maps, blocked when an entry is not written out. */
function readDeclared(
  options: ts.ObjectLiteralExpression,
): Declared | { readonly blocked: readonly Problem[] } | undefined {
  const property = objectProperty(options, "dependencies");
  const dependencies =
    property !== undefined && ts.isPropertyAssignment(property) ? property.initializer : undefined;
  if (dependencies === undefined || !ts.isObjectLiteralExpression(dependencies)) return undefined;
  const kinds = new Map<string, ts.ObjectLiteralExpression>();
  const lists = new Map<string, List>();
  for (const entry of dependencies.properties) {
    const kind = entry.name === undefined ? undefined : propertyName(entry.name);
    const value = ts.isPropertyAssignment(entry) ? entry.initializer : undefined;
    if (kind === undefined || value === undefined)
      return { blocked: [{ node: entry, message: "A dependencies entry is not a plain kind." }] };
    if (ts.isObjectLiteralExpression(value)) kinds.set(kind, value);
    else if (ts.isArrayLiteralExpression(value))
      lists.set(kind, {
        node: value,
        names: value.elements.flatMap((item) => (ts.isStringLiteralLike(item) ? [item.text] : [])),
      });
    else
      return {
        blocked: [{ node: value, message: `The ${kind} dependencies are not written out.` }],
      };
  }
  return kinds.size === 0 ? undefined : { dependencies, kinds, lists };
}

/** Names each map entry from the descriptor its value imports. */
function keyMaps(
  source: CodeSource,
  kinds: ReadonlyMap<string, ts.ObjectLiteralExpression>,
  listOf: (kind: string) => List,
  context: CodeRuleContext,
): Keyed {
  const result: Keyed = { keyed: new Map(), bindings: [], problems: [] };
  for (const [kind, map] of kinds) {
    const list = listOf(kind);
    for (const entry of map.properties) {
      const key = entry.name === undefined ? undefined : propertyName(entry.name);
      const binding = bindingOf(entry);
      const named = binding === undefined ? undefined : nameOfBinding(source, binding, context);
      if (key === undefined || named === undefined || !("name" in named)) {
        const reason = named !== undefined && "reason" in named ? named.reason : undefined;
        result.problems.push({
          node: entry,
          message: reason ?? `A ${kind} entry is not a key and an imported descriptor.`,
        });
        continue;
      }
      result.keyed.set(`${kind}.${key}`, named.name);
      result.bindings.push(binding!);
      if (!list.names.includes(named.name)) list.names.push(named.name);
    }
  }
  return result;
}

/** The identifier a map entry's value is: `{ prices }` or `{ prices: pricesCache }`. */
function bindingOf(entry: ts.ObjectLiteralElementLike): string | undefined {
  if (ts.isShorthandPropertyAssignment(entry)) return entry.name.text;
  if (ts.isPropertyAssignment(entry) && ts.isIdentifier(entry.initializer))
    return entry.initializer.text;
  return undefined;
}

/** The `onBefore` and `onAfter` hooks written inline, which receive the handler's context, and a problem for each that is not. */
function hooks(options: ts.ObjectLiteralExpression): {
  readonly inline: readonly ts.FunctionLikeDeclaration[];
  readonly problems: readonly Problem[];
} {
  const inline: ts.FunctionLikeDeclaration[] = [];
  const problems: Problem[] = [];
  for (const name of ["onBefore", "onAfter"]) {
    const property = objectProperty(options, name);
    if (property === undefined) continue;
    const value = ts.isPropertyAssignment(property) ? property.initializer : undefined;
    if (ts.isMethodDeclaration(property)) inline.push(property);
    else if (value !== undefined && (ts.isArrowFunction(value) || ts.isFunctionExpression(value)))
      inline.push(value);
    else
      problems.push({
        node: property,
        message: `The ${name} hook is not written inline, so its reads cannot be followed.`,
      });
  }
  return { inline, problems };
}

/** The reads of the handler and its hooks together. */
function mergeUses(all: readonly HandlerUses[]): HandlerUses {
  return {
    keys: all.flatMap((uses) => uses.keys),
    database: all.some((uses) => uses.database),
    problems: all.flatMap((uses) => uses.problems),
  };
}

/** What renaming the reads needs. */
interface Renaming {
  readonly source: CodeSource;
  readonly uses: HandlerUses;
  readonly kinds: ReadonlyMap<string, ts.ObjectLiteralExpression>;
  readonly keyed: ReadonlyMap<string, string>;
  readonly listOf: (kind: string) => List;
  readonly problems: Problem[];
  readonly context: CodeRuleContext;
}

/** Rewrites each read to its name, and declares the constants and prompts read ambiently. */
function renameUses({
  source,
  uses,
  kinds,
  keyed,
  listOf,
  problems,
  context,
}: Renaming): TextEdit[] {
  const values = valueNames(context);
  const edits: TextEdit[] = [];
  for (const use of uses.keys) {
    if (kinds.has(use.kind)) {
      const name = keyed.get(`${use.kind}.${use.key}`);
      if (name === undefined)
        problems.push({ node: use.node, message: `${use.kind}.${use.key} is not declared.` });
      else
        edits.push(
          replaceNode(source, use.node, use.kind === "databases" ? name : contextPath(name)),
        );
      continue;
    }
    const constants = use.kind === "constants";
    const name = (constants ? values.constants : values.prompts).get(use.key);
    if (name === undefined) {
      const what = constants ? "constants descriptor defines" : "prompt is exported as";
      problems.push({ node: use.node, message: `No single ${what} ${use.key}.` });
      continue;
    }
    const list = listOf(use.kind);
    if (!list.names.includes(name)) list.names.push(name);
    const path = constants ? `${contextPath(name)}.${use.key}` : contextPath(name);
    edits.push(replaceNode(source, use.node, path));
  }
  return edits;
}

/** Writes each kind's list: over its map, over its earlier list, or as a new property. */
function listEdits(
  source: CodeSource,
  dependencies: ts.ObjectLiteralExpression,
  kinds: ReadonlyMap<string, ts.ObjectLiteralExpression>,
  lists: ReadonlyMap<string, List>,
): TextEdit[] {
  const text = (names: readonly string[]) =>
    `[${names.map((name) => JSON.stringify(name)).join(", ")}]`;
  return [...lists].flatMap(([kind, list]) => {
    const map = kinds.get(kind);
    // An empty map becomes an empty list: a map left beside lists is refused at load.
    if (map !== undefined) return [replaceNode(source, map, text(list.names))];
    if (list.names.length === 0) return [];
    if (list.node !== undefined) return [replaceNode(source, list.node, text(list.names))];
    return [appendProperty(source, dependencies, `${kind}: ${text(list.names)}`)];
  });
}
