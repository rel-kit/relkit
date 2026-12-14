/**
 * Rule `test-fakes`: a test names entries as the configuration does (design D16). In the options of
 * `createTestApplication`, `resourceProviders: "fake"` becomes `fakes: "all"` (and `"configured"`,
 * the default, is dropped), and the capability-keyed `providers` becomes `replace`, keyed by
 * configuration key and entry: `{ bucket: { assets } }` becomes `{ storage: { assets } }`, a job,
 * model or email profile goes under its `providers` category. One entry replaced under two
 * capabilities, a spread, or an option not written inline is left with a finding.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applyTextEdits,
  findingAt,
  indentOf,
  literalText,
  objectProperty,
  propertyName,
  removeProperty,
  replaceNode,
  type TextEdit,
} from "../code-edits.js";
import { namedImports } from "../code-imports.js";
import type { CodeFinding, CodeRule } from "../code-migration.types.js";
import { defineCalls } from "./rule-support.js";
import { configEntries, entryGroup, type ConfigEntries } from "./test-fakes-config.js";

const ID = "test-fakes";

/** One replacement moved to its entry: the path above the entry, the entry key and the text. */
interface Moved {
  readonly group: readonly string[];
  readonly entry: string;
  readonly text: string;
}

export const testFakesRule: CodeRule = {
  id: ID,
  summary: "Name test fakes and replacements by configuration key and entry",
  guide: ID,
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    if (!/\bresourceProviders\b|\bproviders\s*:/.test(file.text))
      return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const locals = new Set(
      namedImports(source, (module) => module.startsWith("@relkit/testing"))
        .filter(({ imported }) => imported === "createTestApplication")
        .map(({ local }) => local),
    );
    if (locals.size === 0) return { text: file.text, findings: [] };
    const config = configEntries(context.sources);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    for (const { options } of defineCalls(source, locals, 1))
      rewriteOptions(source, options, config, edits, findings);
    return { text: applyTextEdits(file.text, edits), findings };
  },
};

/**
 * Rewrites `resourceProviders` and `providers` of one options object.
 * @param source - Parsed file.
 * @param options - The second argument of `createTestApplication`.
 * @param config - The configuration's entry keys.
 * @param edits - Collects the edits.
 * @param findings - Collects what is left by hand.
 * @returns Nothing.
 */
function rewriteOptions(
  source: CodeSource,
  options: ts.ObjectLiteralExpression,
  config: ConfigEntries,
  edits: TextEdit[],
  findings: CodeFinding[],
): void {
  const switchProperty = objectProperty(options, "resourceProviders");
  if (switchProperty !== undefined) {
    const value = ts.isPropertyAssignment(switchProperty)
      ? literalText(switchProperty.initializer)
      : undefined;
    if (value === "fake")
      edits.push(
        objectProperty(options, "fakes") === undefined
          ? replaceNode(source, switchProperty, 'fakes: "all"')
          : removeProperty(source, switchProperty),
      );
    else if (value === "configured") edits.push(removeProperty(source, switchProperty));
    else findings.push(note(source, switchProperty, 'resourceProviders is not "fake"'));
  }
  const providers = objectProperty(options, "providers");
  if (providers === undefined) return;
  if (objectProperty(options, "replace") !== undefined) {
    findings.push(note(source, providers, "the options already have replace"));
    return;
  }
  const map = ts.isPropertyAssignment(providers) ? providers.initializer : undefined;
  const moved =
    map !== undefined && ts.isObjectLiteralExpression(map)
      ? plan(source, map, config)
      : "providers is not written inline";
  if (typeof moved === "string") findings.push(note(source, providers, moved));
  else edits.push(replaceNode(source, providers, `replace: ${written(source, providers, moved)}`));
}

/**
 * Moves each capability-keyed replacement to its entry.
 * @param source - Parsed file.
 * @param map - The `providers` object literal.
 * @param config - The configuration's entry keys.
 * @returns The moved replacements, or why they must be moved by hand.
 */
function plan(
  source: CodeSource,
  map: ts.ObjectLiteralExpression,
  config: ConfigEntries,
): readonly Moved[] | string {
  const moved: Moved[] = [];
  const seen = new Set<string>();
  for (const capability of map.properties) {
    const name = ts.isPropertyAssignment(capability) ? propertyName(capability.name) : undefined;
    if (name === undefined || !ts.isPropertyAssignment(capability))
      return "providers holds a spread or a method";
    if (!ts.isObjectLiteralExpression(capability.initializer))
      return `providers.${name} is not written inline`;
    for (const profile of capability.initializer.properties) {
      const entry =
        ts.isPropertyAssignment(profile) || ts.isShorthandPropertyAssignment(profile)
          ? propertyName(profile.name)
          : undefined;
      if (entry === undefined) return `providers.${name} holds a spread or a method`;
      const group = entryGroup(name, entry, config);
      if (group === undefined) return `providers.${name} is not a capability`;
      const path = [...group, entry].join(".");
      if (seen.has(path)) return `${path} is replaced under two capabilities; keep one replacement`;
      seen.add(path);
      moved.push({ group, entry, text: profile.getText(source) });
    }
  }
  return moved;
}

/**
 * Writes the `replace` object, nesting the moved replacements by their group.
 * @param source - Parsed file.
 * @param property - The `providers` property, for its layout.
 * @param moved - The moved replacements, in source order.
 * @returns The object text.
 */
function written(source: CodeSource, property: ts.Node, moved: readonly Moved[]): string {
  type Tree = Map<string, Tree | string>;
  const tree: Tree = new Map();
  for (const { group, entry, text } of moved) {
    let node = tree;
    for (const key of group) {
      const next = node.get(key);
      if (next instanceof Map) node = next;
      else node.set(key, (node = new Map()));
    }
    node.set(entry, text);
  }
  const multiline = property.getText(source).includes("\n");
  const render = (node: Tree, indent: string): string => {
    const items = [...node].map(([key, value]) =>
      typeof value === "string" ? value : `${key}: ${render(value, `${indent}  `)}`,
    );
    if (!multiline) return `{ ${items.join(", ")} }`;
    return `{\n${items.map((item) => `${indent}  ${item},`).join("\n")}\n${indent}}`;
  };
  return render(tree, indentOf(source, property));
}

function note(source: CodeSource, node: ts.Node, reason: string): CodeFinding {
  return findingAt(
    source,
    node,
    ID,
    `${reason}; write fakes: "all" and replace, keyed by configuration key and entry, by hand.`,
  );
}
