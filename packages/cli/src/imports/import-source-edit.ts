/**
 * Adds what `relkit add service --from --update` found missing to an existing import's
 * `service.ts` (design D23, Labs): top-level entry keys, props and hook stubs. It only inserts:
 * every line the developer wrote stays as it is. The `importService` call is found by syntax, and
 * an options argument that is not an object literal is refused with the scaffold's
 * `RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE`, since nothing can be inserted into it.
 */
import ts from "../typescript-parser.js";
import { insertMember, unsupported } from "../scaffolding/source-factory-edit.js";
import { hookStubLines, type HookStub } from "./import-source.js";

/**
 * What `--update` adds to an import.
 * @experimental
 */
export interface ImportAdditions {
  /** Entries by option key. */
  readonly entries: Readonly<Record<string, string>>;
  /** Props by key, as source literals. */
  readonly props: Readonly<Record<string, string>>;
  /** Required hooks to stub. */
  readonly hooks: readonly HookStub[];
}

/**
 * Whether there is anything to add.
 * @param additions - What `--update` found.
 * @returns True when no key, prop or hook is missing.
 * @experimental
 */
export function noAdditions(additions: ImportAdditions): boolean {
  return (
    Object.keys(additions.entries).length === 0 &&
    Object.keys(additions.props).length === 0 &&
    additions.hooks.length === 0
  );
}

/**
 * Inserts the additions into an import's source.
 * @param text - The `service.ts` text.
 * @param folder - The import's folder, named in hook stubs.
 * @param additions - What to add.
 * @returns The new text; unchanged when there is nothing to add.
 * @throws AddScaffoldError when the call or its options cannot be edited.
 * @experimental
 */
export function addToImport(text: string, folder: string, additions: ImportAdditions): string {
  if (noAdditions(additions)) return text;
  let source = withOptions(text);
  for (const [key, entry] of Object.entries(additions.entries))
    source = insertLines(source, optionsOf(source), [`${key}: ${JSON.stringify(entry)},`]);
  for (const [key, value] of Object.entries(additions.props)) {
    const props = nestedOf(optionsOf(source), "props");
    source =
      props === undefined
        ? insertLines(source, optionsOf(source), ["props: {", `  ${key}: ${value},`, "},"])
        : insertLines(source, props, [`${key}: ${value},`]);
  }
  for (const hook of additions.hooks) {
    const hooks = nestedOf(optionsOf(source), "hooks");
    const stub = hookStubLines(hook, folder, hooks === undefined ? "  " : "");
    source =
      hooks === undefined
        ? insertLines(source, optionsOf(source), ["hooks: {", ...stub, "},"])
        : insertLines(source, hooks, stub);
  }
  return source;
}

/**
 * Inserts members as the last lines of an object literal, indented one step past its closing line.
 * A one-line object takes them on its line instead, without comments.
 * @param source - The module's text.
 * @param object - The object literal, parsed from `source`.
 * @param lines - The members' lines, relative to the members' indent, each member ending in `,`.
 * @returns The new text.
 */
function insertLines(
  source: string,
  object: ts.ObjectLiteralExpression,
  lines: readonly string[],
): string {
  const close = object.getEnd() - 1;
  if (!source.slice(object.getStart() + 1, close).includes("\n"))
    // A comment would swallow the rest of the line, so a one-line object gets none.
    return insertMember(
      source,
      object,
      lines
        .filter((line) => !line.trimStart().startsWith("//"))
        .map((line) => line.trim())
        .join(" ")
        .replace(/,$/u, ""),
    );
  const lineStart = source.lastIndexOf("\n", close - 1) + 1;
  const indent = `${source.slice(lineStart, close).match(/^\s*/u)?.[0] ?? ""}  `;
  const last = object.properties.at(-1);
  const comma =
    last !== undefined && !source.slice(last.getEnd(), close).trimStart().startsWith(",");
  const at = last === undefined ? lineStart : last.getEnd();
  return `${source.slice(0, at)}${comma ? "," : ""}${source.slice(at, lineStart)}${lines
    .map((line) => `${indent}${line}`)
    .join("\n")}\n${source.slice(lineStart)}`;
}

/**
 * Gives the module's `importService` call an empty options object when it has none.
 * @param text - The module's text.
 * @returns The text with an options argument.
 */
function withOptions(text: string): string {
  const call = callOf(ts.createSourceFile("service.ts", text, ts.ScriptTarget.Latest, true));
  if (call.arguments[1] !== undefined) return text;
  const first = call.arguments[0]!;
  return `${text.slice(0, first.getEnd())}, {\n}${text.slice(first.getEnd())}`;
}

/**
 * The options object of the module's `importService` call.
 * @param text - The module's text, with an options argument.
 * @returns The object literal, parsed from `text` as it is now.
 * @throws AddScaffoldError when the options are not an object literal.
 */
function optionsOf(text: string): ts.ObjectLiteralExpression {
  const options = callOf(ts.createSourceFile("service.ts", text, ts.ScriptTarget.Latest, true))
    .arguments[1];
  if (options === undefined || !ts.isObjectLiteralExpression(options))
    unsupported("importService options");
  return options;
}

/**
 * Finds the module's `importService` call.
 * @param file - The parsed module.
 * @returns The call.
 * @throws AddScaffoldError when there is none.
 */
function callOf(file: ts.SourceFile): ts.CallExpression {
  let call: ts.CallExpression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(file) === "importService")
      call ??= node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (call === undefined || call.arguments.length === 0) unsupported("importService call");
  return call;
}

/** A nested object literal of the options, under a static key. */
function nestedOf(
  options: ts.ObjectLiteralExpression,
  key: string,
): ts.ObjectLiteralExpression | undefined {
  const found = options.properties.find(
    (property) =>
      property.name !== undefined && ts.isIdentifier(property.name) && property.name.text === key,
  );
  if (found === undefined) return undefined;
  if (!ts.isPropertyAssignment(found) || !ts.isObjectLiteralExpression(found.initializer))
    unsupported(key);
  return found.initializer;
}
