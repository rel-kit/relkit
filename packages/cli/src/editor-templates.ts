/**
 * Editor support for template names: go-to-definition from a descriptor's `template` string, or
 * from the `id` of a descriptor that names none, to the template file; from the id in
 * `TemplateProps<"<id>">` to the descriptor; and quick fixes that replace an unknown `template`
 * name with a registered one. The type errors themselves come from the generated registry through
 * plain `tsc`, so nothing here changes a check result.
 */
import type ts from "./typescript-parser.js";

const FOLDERS = { email: "src/templates/emails", pdf: "src/templates/pdfs" } as const;
const FACTORIES: Readonly<Record<string, "email" | "pdf">> = {
  defineEmail: "email",
  definePdf: "pdf",
};

/** What the plugin reads besides the program: the project root and its files. */
export interface TemplateFiles {
  readonly root: string;
  readonly fileExists: (path: string) => boolean;
  readonly templateNames: (kind: "email" | "pdf") => readonly string[];
}

/** A string literal in a descriptor and what it is. */
interface DescriptorString {
  readonly literal: ts.StringLiteral;
  readonly kind: "email" | "pdf";
  readonly property: "template" | "id";
  readonly call: ts.CallExpression;
}

/**
 * Finds the template or descriptor a string at a position names.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param fileName - The file the editor asks about.
 * @param position - The caret.
 * @param files - The project's template files.
 * @returns The definition, or undefined when the position names none.
 */
export function templateDefinition(
  typescript: typeof ts,
  program: ts.Program,
  fileName: string,
  position: number,
  files: TemplateFiles,
): ts.DefinitionInfoAndBoundSpan | undefined {
  const source = program.getSourceFile(fileName);
  if (source === undefined) return undefined;
  const literal = stringAt(typescript, source, position);
  if (literal === undefined) return undefined;
  const span = { start: literal.getStart(source) + 1, length: literal.text.length };
  const found = descriptorString(typescript, literal);
  if (found !== undefined) {
    if (found.property === "id" && property(typescript, found.call, "template") !== undefined)
      return undefined;
    const name =
      found.property === "template" ? literal.text : descriptorName(source.fileName, found.kind);
    const path = `${files.root}/${FOLDERS[found.kind]}/${name}.tsx`;
    if (!files.fileExists(path)) return undefined;
    return { textSpan: span, definitions: [definition(typescript, path, name, 0, 0)] };
  }
  if (!isTemplatePropsId(typescript, literal)) return undefined;
  for (const candidate of program.getSourceFiles()) {
    if (candidate.isDeclarationFile) continue;
    const id = descriptorId(typescript, candidate, literal.text);
    if (id === undefined) continue;
    const start = id.getStart(candidate);
    return {
      textSpan: span,
      definitions: [
        definition(typescript, candidate.fileName, literal.text, start, id.getWidth(candidate)),
      ],
    };
  }
  return undefined;
}

/**
 * Offers one fix per registered template of the kind when a `template` string names none, the
 * closest name first.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param fileName - The file with the error.
 * @param start - The error's start.
 * @param files - The project's template files.
 * @returns The fixes, or none.
 */
export function templateNameFixes(
  typescript: typeof ts,
  program: ts.Program,
  fileName: string,
  start: number,
  files: TemplateFiles,
): readonly ts.CodeFixAction[] {
  const source = program.getSourceFile(fileName);
  const literal = source === undefined ? undefined : stringAt(typescript, source, start);
  const found = literal === undefined ? undefined : descriptorString(typescript, literal);
  if (source === undefined || literal === undefined || found?.property !== "template") return [];
  const names = files.templateNames(found.kind);
  if (names.includes(literal.text)) return [];
  return [...names]
    .sort((left, right) => distance(literal.text, left) - distance(literal.text, right))
    .map((name) => ({
      fixName: "relkitTemplateName",
      description: `Use the template "${name}"`,
      changes: [
        {
          fileName: source.fileName,
          textChanges: [
            {
              span: { start: literal.getStart(source), length: literal.getWidth(source) },
              newText: JSON.stringify(name),
            },
          ],
        },
      ],
    }));
}

/** The string literal that contains a position, if any. */
function stringAt(typescript: typeof ts, source: ts.SourceFile, position: number) {
  const visit = (node: ts.Node): ts.StringLiteral | undefined => {
    if (position < node.getStart(source) || position > node.getEnd()) return undefined;
    if (typescript.isStringLiteral(node)) return node;
    return typescript.forEachChild(node, visit);
  };
  return visit(source);
}

/** Reads a literal as the `template` or `id` of a `defineEmail` or `definePdf` call. */
function descriptorString(
  typescript: typeof ts,
  literal: ts.StringLiteral,
): DescriptorString | undefined {
  const assignment = literal.parent;
  if (!typescript.isPropertyAssignment(assignment) || assignment.initializer !== literal)
    return undefined;
  const key = propertyName(typescript, assignment.name);
  if (key !== "template" && key !== "id") return undefined;
  const object = assignment.parent;
  const call = object.parent;
  if (!typescript.isCallExpression(call) || call.arguments[0] !== object) return undefined;
  const kind = FACTORIES[calleeName(typescript, call.expression) ?? ""];
  return kind === undefined ? undefined : { literal, kind, property: key, call };
}

/** Whether a literal is the type argument of `TemplateProps<…>`. */
function isTemplatePropsId(typescript: typeof ts, literal: ts.StringLiteral): boolean {
  const type = literal.parent;
  const reference = type?.parent;
  if (!typescript.isLiteralTypeNode(type) || reference === undefined) return false;
  if (!typescript.isTypeReferenceNode(reference) || reference.typeArguments?.[0] !== type)
    return false;
  const name = reference.typeName;
  return (typescript.isIdentifier(name) ? name.text : name.right.text) === "TemplateProps";
}

/** The `id` literal of the descriptor with that id in a file, if any. */
function descriptorId(typescript: typeof ts, source: ts.SourceFile, id: string) {
  if (!source.text.includes(id)) return undefined;
  const visit = (node: ts.Node): ts.StringLiteral | undefined => {
    if (typescript.isStringLiteral(node) && node.text === id) {
      const found = descriptorString(typescript, node);
      if (found?.property === "id") return node;
    }
    return typescript.forEachChild(node, visit);
  };
  return visit(source);
}

/** The property of a descriptor's object, if present. */
function property(typescript: typeof ts, call: ts.CallExpression, name: string) {
  const object = call.arguments[0];
  if (object === undefined || !typescript.isObjectLiteralExpression(object)) return undefined;
  return object.properties.find(
    (entry) => entry.name !== undefined && propertyName(typescript, entry.name) === name,
  );
}

function propertyName(typescript: typeof ts, name: ts.PropertyName): string | undefined {
  return typescript.isIdentifier(name) || typescript.isStringLiteral(name) ? name.text : undefined;
}

function calleeName(typescript: typeof ts, callee: ts.Expression): string | undefined {
  if (typescript.isIdentifier(callee)) return callee.text;
  return typescript.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
}

/** The descriptor's file name without `.email.ts` or `.pdf.ts`, its default template name. */
function descriptorName(fileName: string, kind: "email" | "pdf"): string {
  const base = fileName.split(/[\\/]/).at(-1) ?? "";
  return base.replace(/\.(?:[cm]?[jt]sx?)$/i, "").replace(new RegExp(`\\.${kind}$`), "");
}

function definition(
  typescript: typeof ts,
  fileName: string,
  name: string,
  start: number,
  length: number,
): ts.DefinitionInfo {
  return {
    fileName,
    textSpan: { start, length },
    kind: typescript.ScriptElementKind.moduleElement,
    name,
    containerKind: typescript.ScriptElementKind.unknown,
    containerName: "",
  };
}

/** Levenshtein distance, to put the closest template name first. */
function distance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1)
      current[column] = Math.min(
        previous[column]! + 1,
        current[column - 1]! + 1,
        previous[column - 1]! + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
    previous = current;
  }
  return previous[right.length]!;
}
