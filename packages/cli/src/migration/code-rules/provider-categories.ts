/**
 * Rule `provider-categories`: `providers` groups its entries by category (design D24, D25). A flat
 * `providers` map in a `defineApp` call becomes the category form, each entry moved under the key
 * it has, so its stored name, its `connection` values and its prefixed variables stay
 * (`email: resend()` becomes `email: { email: resend() }`). An entry's category comes from the
 * package its factory is imported from (`@relkit/resend` is `email`); a `providers` object with an
 * entry whose category cannot be told, a spread, or a value that is not written inline is left
 * with a finding. An object that already holds a category is left alone, so a second run changes
 * nothing.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applyTextEdits,
  findingAt,
  indentOf,
  literalText,
  objectProperty,
  replaceNode,
  type TextEdit,
} from "../code-edits.js";
import { namedImports } from "../code-imports.js";
import type { CodeFinding, CodeRule } from "../code-migration.types.js";
import { defineCalls, relkitLocals } from "./rule-support.js";

const ID = "provider-categories";

/** The category of each adapter package's entries, in the order categories are written. */
const CATEGORY_OF_MODULE: Readonly<Record<string, string>> = {
  "@relkit/ai-sdk": "ai",
  "@relkit/langchain": "ai",
  "@relkit/inngest": "jobs",
  "@relkit/trigger": "jobs",
  "@relkit/resend": "email",
  "@relkit/usesend": "email",
  "@relkit/ses": "email",
  "@relkit/fcm": "push",
  "@relkit/onesignal": "push",
};
const ORDER = ["ai", "jobs", "email", "push"];

export const providerCategoriesRule: CodeRule = {
  id: ID,
  summary: "Group the entries of providers by category, keeping each entry's key",
  guide: ID,
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file) => {
    if (!/\bproviders\b/.test(file.text)) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const categories = factoryCategories(source);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    for (const { options } of defineCalls(source, relkitLocals(source, "defineApp"))) {
      const property = objectProperty(options, "providers");
      if (property === undefined) continue;
      const map = ts.isPropertyAssignment(property) ? property.initializer : undefined;
      if (map === undefined || !ts.isObjectLiteralExpression(map)) {
        findings.push(note(source, property, "providers is not written inline"));
        continue;
      }
      const planned = plan(source, map, categories);
      if (typeof planned === "string") findings.push(note(source, map, planned));
      else if (planned !== undefined) edits.push(replaceNode(source, map, planned.text));
    }
    return { text: applyTextEdits(file.text, edits), findings };
  },
};

/**
 * Plans the category form of one `providers` object.
 * @param source - Parsed file.
 * @param map - The `providers` object literal.
 * @param categories - The category of each imported adapter factory, by local name.
 * @returns The new object text; a reason when it must be moved by hand; undefined when nothing
 * is to change (no entries, or already in categories).
 */
function plan(
  source: CodeSource,
  map: ts.ObjectLiteralExpression,
  categories: ReadonlyMap<string, string>,
): { readonly text: string } | string | undefined {
  const groups = new Map<string, ts.ObjectLiteralElementLike[]>();
  for (const entry of map.properties) {
    if (!ts.isPropertyAssignment(entry) && !ts.isShorthandPropertyAssignment(entry))
      return "providers holds a spread or a method";
    const value = ts.isPropertyAssignment(entry) ? entry.initializer : entry.name;
    // A category, or the two forms mixed (an error the check names): leave the object alone.
    if (ts.isObjectLiteralExpression(value)) return undefined;
    const category = categoryOf(source, value, categories);
    if (category === undefined)
      return `the category of providers.${entry.name.getText(source)} is not known (ai, jobs, email or push)`;
    groups.set(category, [...(groups.get(category) ?? []), entry]);
  }
  if (groups.size === 0) return undefined;
  const ordered = ORDER.filter((category) => groups.has(category)).map(
    (category) => [category, groups.get(category) ?? []] as const,
  );
  return { text: written(source, map, ordered) };
}

/**
 * Writes the category form, on one line when the object was on one line.
 * @param source - Parsed file.
 * @param map - The `providers` object literal.
 * @param groups - Each category with its entries, in order.
 * @returns The new object text.
 */
function written(
  source: CodeSource,
  map: ts.ObjectLiteralExpression,
  groups: readonly (readonly [string, readonly ts.ObjectLiteralElementLike[]])[],
): string {
  if (!map.getText(source).includes("\n"))
    return `{ ${groups
      .map(([category, entries]) => {
        const inner = entries.map((entry) => entry.getText(source)).join(", ");
        return `${category}: { ${inner} }`;
      })
      .join(", ")} }`;
  const indent = indentOf(source, map);
  const lines = groups.flatMap(([category, entries]) => [
    `${indent}  ${category}: {`,
    ...entries.flatMap((entry) => [
      ...leadingComments(source, entry).map((comment) => `${indent}    ${comment}`),
      `${indent}    ${entry.getText(source)},`,
    ]),
    `${indent}  },`,
  ]);
  return `{\n${lines.join("\n")}\n${indent}}`;
}

/**
 * Reads the comments above an entry, one per line, so a moved entry keeps them.
 * @param source - Parsed file.
 * @param entry - An entry of `providers`.
 * @returns The comment lines, trimmed.
 */
function leadingComments(source: CodeSource, entry: ts.Node): readonly string[] {
  return source
    .getFullText()
    .slice(entry.getFullStart(), entry.getStart(source))
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Tells an entry's category from the package its factory is imported from.
 * @param source - Parsed file.
 * @param value - The entry's value, such as `resend()` or a local constant holding one.
 * @param categories - The category of each imported adapter factory, by local name.
 * @returns The category, or undefined when it cannot be told.
 */
function categoryOf(
  source: CodeSource,
  value: ts.Expression,
  categories: ReadonlyMap<string, string>,
): string | undefined {
  if (ts.isCallExpression(value) && ts.isIdentifier(value.expression))
    return categories.get(value.expression.text);
  // A top-level `const` of the file holding a factory call is followed once.
  if (ts.isIdentifier(value)) {
    const initializer = topLevelConstant(source, value.text);
    if (initializer !== undefined && !ts.isIdentifier(initializer))
      return categoryOf(source, initializer, categories);
  }
  return undefined;
}

/**
 * Maps each local name imported from an adapter package to that package's category.
 * @param source - Parsed file.
 * @returns The category by local name.
 */
function factoryCategories(source: CodeSource): ReadonlyMap<string, string> {
  return new Map(
    namedImports(source, (module) => Object.hasOwn(CATEGORY_OF_MODULE, module)).map((entry) => [
      entry.local,
      CATEGORY_OF_MODULE[literalText(entry.declaration.moduleSpecifier) ?? ""] ?? "",
    ]),
  );
}

function topLevelConstant(source: CodeSource, name: string): ts.Expression | undefined {
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if ((statement.declarationList.flags & ts.NodeFlags.Const) === 0) continue;
    for (const declaration of statement.declarationList.declarations)
      if (ts.isIdentifier(declaration.name) && declaration.name.text === name)
        return declaration.initializer;
  }
  return undefined;
}

function note(source: CodeSource, node: ts.Node, reason: string): CodeFinding {
  return findingAt(
    source,
    node,
    ID,
    `${reason}; move its entries into ai, jobs, email and push by hand, keeping each key.`,
  );
}
