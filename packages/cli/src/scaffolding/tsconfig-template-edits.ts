/**
 * Makes the three `tsconfig.json` edits a project needs before its first template: `"jsx":
 * "react-jsx"`, `src/templates/**\/*.tsx` under `include` and the generated `template-checks.ts`
 * under `files`. Each edit inserts text into the file as written, so its comments, order and
 * spacing stay, and an edit already made is skipped.
 */

import ts from "../typescript-parser.js";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";

/** The `include` pattern of the templates; it covers no `.tsx` file outside `src/templates`. */
export const TEMPLATE_INCLUDE = "src/templates/**/*.tsx";
/** The generated props checks, listed under `files`. */
export const TEMPLATE_CHECKS_PATH = ".relkit/generated/template-checks.ts";
/** Patterns that already include every template. */
const COVERING = new Set([TEMPLATE_INCLUDE, "src/**/*.tsx", "src/templates/**/*", "src/**/*"]);

/** One insertion or replacement in the original text. */
interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/**
 * Applies the three edits.
 * @param source - `tsconfig.json` as written.
 * @returns The edited text; the same text when every edit is present.
 * @throws AddScaffoldError when the file is not a JSON object.
 */
export function addTemplateTsconfigEdits(source: string): string {
  const file = ts.parseJsonText("tsconfig.json", source);
  const root = file.statements[0]?.expression;
  const invalid = ts.parseConfigFileTextToJson("tsconfig.json", source).error !== undefined;
  if (invalid || root === undefined || !ts.isObjectLiteralExpression(root))
    throw new AddScaffoldError(
      ADD_FAILURE_CODES.unsupportedSourceShape,
      "tsconfig.json is not a JSON object; fix it before adding an email or a PDF.",
    );
  const edits: Edit[] = [];
  const options = member(root, "compilerOptions");
  if (options === undefined)
    edits.push(...append(file, root, `"compilerOptions": { "jsx": "react-jsx" }`));
  else if (ts.isObjectLiteralExpression(options.initializer)) {
    const jsx = member(options.initializer, "jsx");
    if (jsx === undefined) edits.push(...append(file, options.initializer, `"jsx": "react-jsx"`));
    else if (!ts.isStringLiteral(jsx.initializer) || jsx.initializer.text !== "react-jsx")
      edits.push({
        start: jsx.initializer.getStart(file),
        end: jsx.initializer.end,
        text: `"react-jsx"`,
      });
  }
  edits.push(
    ...listEdit(file, root, "include", TEMPLATE_INCLUDE, (values) =>
      values.some((value) => COVERING.has(value)),
    ),
  );
  edits.push(
    ...listEdit(file, root, "files", TEMPLATE_CHECKS_PATH, (values) =>
      values.some((value) => value.replace(/^\.\//, "") === TEMPLATE_CHECKS_PATH),
    ),
  );
  return edits
    .sort((left, right) => right.start - left.start)
    .reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), source);
}

/**
 * Adds a value to a list, or the list itself.
 * @param file - The parsed file.
 * @param root - The root object.
 * @param key - `include` or `files`.
 * @param value - The value to add.
 * @param present - Whether the current values already serve.
 * @returns No edit, or one.
 */
function listEdit(
  file: ts.JsonSourceFile,
  root: ts.ObjectLiteralExpression,
  key: string,
  value: string,
  present: (values: readonly string[]) => boolean,
): Edit[] {
  const property = member(root, key);
  if (property === undefined)
    return append(file, root, `${JSON.stringify(key)}: [${JSON.stringify(value)}]`);
  const list = property.initializer;
  if (!ts.isArrayLiteralExpression(list)) return [];
  const values = list.elements.filter(ts.isStringLiteral).map((element) => element.text);
  if (present(values)) return [];
  return append(file, list, JSON.stringify(value));
}

/**
 * Inserts one element after the last element of an object or a list, in the list's own layout.
 * @param file - The parsed file.
 * @param container - The object or the list.
 * @param text - The element.
 * @returns The insertions: a comma after the last element when it has none, then the element.
 */
function append(
  file: ts.JsonSourceFile,
  container: ts.ObjectLiteralExpression | ts.ArrayLiteralExpression,
  text: string,
): Edit[] {
  const elements = ts.isObjectLiteralExpression(container)
    ? container.properties
    : container.elements;
  const last = elements.at(-1);
  const open = container.getStart(file) + 1;
  if (last === undefined) return [{ start: open, end: open, text }];
  const before = file.text.slice(container.getStart(file), last.getStart(file));
  const comma = elements.hasTrailingComma ? "" : ",";
  const lineEnd = file.text.indexOf("\n", last.end);
  if (!before.includes("\n") || lineEnd < 0 || lineEnd >= container.end - 1)
    return [{ start: last.end, end: last.end, text: `, ${text}` }];
  const indent = /\n([ \t]*)[^\n]*$/.exec(before)?.[1] ?? "  ";
  const trailing = elements.hasTrailingComma ? "," : "";
  const element = `\n${indent}${text}${trailing}`;
  if (lineEnd === last.end) return [{ start: last.end, end: last.end, text: comma + element }];
  // A comment after the last element stays on its line: the new element goes on the next one.
  return [
    { start: last.end, end: last.end, text: comma },
    { start: lineEnd, end: lineEnd, text: element },
  ];
}

/**
 * Finds a property by its JSON key.
 * @param object - The object.
 * @param key - The key.
 * @returns The property, or undefined.
 */
function member(
  object: ts.ObjectLiteralExpression,
  key: string,
): ts.PropertyAssignment | undefined {
  return object.properties.find(
    (property): property is ts.PropertyAssignment =>
      ts.isPropertyAssignment(property) &&
      ts.isStringLiteral(property.name) &&
      property.name.text === key,
  );
}
