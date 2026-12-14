/**
 * The deprecated forms that `relkit check` reads from evaluated descriptors, read here from one
 * file's syntax so the editor shows them at their place (design D17, D19): a descriptor that is its
 * file's default export, a service that maps its members by key, and `dependencies` written as maps
 * of imported descriptors. The texts are the check's own (`compiler/deprecation-texts.ts`); a map
 * entry's name comes from the generated registry, `…` where the registry has none.
 */
import { camelCaseSegment, descriptorWord } from "relkit/contracts";
import type ts from "./typescript-parser.js";
import { LISTABLE } from "./compiler/dependency-lists.js";
import {
  dependencyMapText,
  exportDefaultText,
  exportNameText,
  MEMBER_MAPS_TEXT,
} from "./compiler/deprecation-texts.js";
import { descriptorDeclaration, namesRegistries } from "./editor-names.js";
import { perProgram, relativePath } from "./editor-project.js";
import {
  DERIVED,
  descriptorExport,
  isServiceFactory,
  WORD_NAMED,
} from "./migration/code-rules/named-exports-source.js";
import { descriptorIdOf } from "./rename/rename-source.js";
import type { DeprecatedForm } from "./editor.types.js";

/** The kind of each factory whose descriptor is named by its word. */
const KINDS: Readonly<Record<string, string>> = { ...DERIVED, ...WORD_NAMED };

/** The definitions whose `dependencies` the check reads: the `function` and `task` kinds. */
const DEFINITIONS = /^define(?:Function|EventFunction|Task)(?:Effect)?$/;

const namesByProgram = new WeakMap<ts.Program, ReadonlyMap<ts.Node, string>>();

/**
 * The deprecated forms of one file that the check reads from evaluated descriptors.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program, for the registry's names.
 * @param source - The file.
 * @param root - Absolute project root.
 * @returns Each form at its node.
 */
export function deprecatedForms(
  typescript: typeof ts,
  program: ts.Program,
  source: ts.SourceFile,
  root: string,
): readonly DeprecatedForm[] {
  const forms: DeprecatedForm[] = [...exportForms(source, root)];
  let names: ReadonlyMap<ts.Node, string> | undefined;
  /** Reads a definition's member maps and dependency maps. */
  const readCall = (call: ts.CallExpression): void => {
    const options = objectArgument(typescript, call);
    const callee = calleeName(typescript, call);
    if (options === undefined || callee === undefined) return;
    const [members] = mapProperties(typescript, options, (key) => LISTABLE.has(key));
    if (/^define\w*Service$/.test(callee) && members !== undefined)
      forms.push({ node: members, text: MEMBER_MAPS_TEXT });
    const dependencies = DEFINITIONS.test(callee)
      ? property(typescript, options, "dependencies")
      : undefined;
    const value = dependencies?.initializer;
    const maps =
      value !== undefined && typescript.isObjectLiteralExpression(value)
        ? mapProperties(typescript, value, () => true)
        : [];
    if (dependencies === undefined || maps.length === 0) return;
    // The registry's names are read once per program, and only for a file with maps.
    names ??= perProgram(namesByProgram, program, () => registryNames(typescript, program, source));
    const known = names;
    const lists = maps.map(
      (map) => [map.name.getText(source), entryNames(typescript, program, map, known)] as const,
    );
    forms.push({ node: dependencies, text: dependencyMapText(lists) });
  };
  const visit = (node: ts.Node): void => {
    if (typescript.isCallExpression(node)) readCall(node);
    typescript.forEachChild(node, visit);
  };
  visit(source);
  return forms;
}

/**
 * A descriptor that is its file's default export, or is exported under another name than its word.
 * @param source - The file.
 * @param root - Absolute project root.
 * @returns The warning at the export, if any.
 */
function exportForms(source: ts.SourceFile, root: string): readonly DeprecatedForm[] {
  const exported = descriptorExport(source);
  const path = relativePath(source.fileName, root);
  if (exported === undefined || path === undefined) return [];
  const service = isServiceFactory(exported.factory) && exported.factory !== "defineDatabase";
  const kind = service ? "service" : KINDS[exported.factory];
  if (kind === undefined) return [];
  const word = service
    ? camelCaseSegment(path.split("/").slice(-2, -1)[0] ?? "")
    : descriptorWord({ file: path, id: descriptorIdOf(source) });
  if (exported.from === "default")
    return [{ node: exported.statement, text: exportDefaultText(kind, word) }];
  if (exported.from === word) return [];
  return [{ node: exported.statement, text: exportNameText(kind, exported.from, word) }];
}

/**
 * The names of a map's entries, quoted, `…` where the registry names none.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param map - A `dependencies` entry whose value is an object literal.
 * @param names - The registry's name of each descriptor declaration.
 * @returns One name per entry, in order.
 */
function entryNames(
  typescript: typeof ts,
  program: ts.Program,
  map: ts.PropertyAssignment,
  names: ReadonlyMap<ts.Node, string>,
): readonly string[] {
  const checker = program.getTypeChecker();
  // `mapProperties` keeps only entries whose value is an object literal.
  const entries = (map.initializer as ts.ObjectLiteralExpression).properties;
  return entries.map((entry) => {
    let symbol: ts.Symbol | undefined;
    if (typescript.isShorthandPropertyAssignment(entry))
      symbol = checker.getShorthandAssignmentValueSymbol(entry);
    else if (typescript.isPropertyAssignment(entry))
      symbol = checker.getSymbolAtLocation(entry.initializer);
    if (symbol !== undefined && (symbol.flags & typescript.SymbolFlags.Alias) !== 0)
      symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol?.declarations?.[0];
    const name = declaration === undefined ? undefined : names.get(declaration);
    return name === undefined ? "…" : JSON.stringify(name);
  });
}

/**
 * Every descriptor declaration the registry names, with its name.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param source - A file of the program, from which the global registry is in scope.
 * @returns The name of each declaration.
 */
function registryNames(
  typescript: typeof ts,
  program: ts.Program,
  source: ts.SourceFile,
): ReadonlyMap<ts.Node, string> {
  const checker = program.getTypeChecker();
  const names = new Map<ts.Node, string>();
  for (const registry of namesRegistries(typescript, checker, source).values())
    for (const entry of checker.getDeclaredTypeOfSymbol(registry).getProperties()) {
      const declaration = descriptorDeclaration(typescript, checker, entry);
      if (declaration !== undefined) names.set(declaration, entry.name);
    }
  return names;
}

/** The properties of an object whose key passes and whose value is an object literal. */
function mapProperties(
  typescript: typeof ts,
  object: ts.ObjectLiteralExpression,
  key: (name: string) => boolean,
): ts.PropertyAssignment[] {
  return object.properties.filter(
    (entry): entry is ts.PropertyAssignment =>
      typescript.isPropertyAssignment(entry) &&
      key(entry.name.getText()) &&
      typescript.isObjectLiteralExpression(entry.initializer),
  );
}

/** A property of an object, written as `name: value`. */
function property(typescript: typeof ts, object: ts.ObjectLiteralExpression, name: string) {
  return object.properties.find(
    (entry): entry is ts.PropertyAssignment =>
      typescript.isPropertyAssignment(entry) && entry.name.getText() === name,
  );
}

/** A call's first argument, when it is an object literal. */
function objectArgument(typescript: typeof ts, call: ts.CallExpression) {
  const first = call.arguments[0];
  return first !== undefined && typescript.isObjectLiteralExpression(first) ? first : undefined;
}

/** The called name: `defineService` or `relkit.defineService`. */
function calleeName(typescript: typeof ts, call: ts.CallExpression): string | undefined {
  const callee = call.expression;
  if (typescript.isIdentifier(callee)) return callee.text;
  return typescript.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
}
