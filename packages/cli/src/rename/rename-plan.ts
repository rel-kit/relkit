/**
 * Computes every edit of a descriptor rename from the sources alone (design D15): the file or its
 * `id`, its export, the imports of it, the service's lists or maps, the handle paths and every
 * reference by name (`rename-names.ts`). The editor plugin shares this module with `relkit rename`.
 */
import { posix } from "node:path";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../migration/code-parser.js";
import { applyTextEdits, replaceNode, type TextEdit } from "../migration/code-edits.js";
import { descriptorExport } from "../migration/code-rules/named-exports-source.js";
import { resolveSource } from "../migration/code-rules/descriptor-bindings.js";
import { keyedBy } from "./rename-identity.js";
import { idLiteralOf, lineOf, renameBinding } from "./rename-source.js";
import { KIND_SUFFIX, renameTarget } from "./rename-target.js";
import { names } from "./rename-names.js";
import type { RenameLine, RenamePlan, RenameRefusal, RenameRequest } from "./rename.types.js";

const kebab = (word: string) => word.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/**
 * Plans a rename.
 * @param sources - Every authored source, by project-relative path.
 * @param request - The rename.
 * @returns Every edit and preview line, or why the rename is refused.
 */
export function planRename(
  sources: ReadonlyMap<string, string>,
  request: RenameRequest,
): RenamePlan | RenameRefusal {
  const found = renameTarget(sources, request);
  if ("code" in found) return found;
  const { target, word } = found;
  const files = new Map<string, string | undefined>();
  const edited = new Map<string, readonly TextEdit[]>();
  const lines: RenameLine[] = [];
  const note = (file: string, source: CodeSource, node: ts.Node, text: string) =>
    lines.push({ file, line: lineOf(source, node), text });

  // The descriptor's own file: its `id`, or its file name, and its export.
  const text = sources.get(target.path) ?? "";
  const source = parseCodeSource(target.path, text);
  const edits: TextEdit[] = [];
  const id = idLiteralOf(source);
  const suffix = `.${KIND_SUFFIX[request.kind]}.ts`;
  const path =
    id === undefined ? `${posix.dirname(target.path)}/${kebab(word)}${suffix}` : target.path;
  if (id !== undefined) {
    const segment = id.text.split(".").at(-1) ?? "";
    const next = id.text.includes(".")
      ? `${id.text.slice(0, id.text.lastIndexOf(".") + 1)}${segment.includes("-") ? kebab(word) : word}`
      : word;
    edits.push(replaceNode(source, id, JSON.stringify(next)));
    note(target.path, source, id, `id "${id.text}" becomes "${next}"`);
  }
  edits.push(...jobName(source, target.word, word));
  const binding = descriptorExport(source)?.binding;
  if (binding === target.word) {
    edits.push(...renameBinding(source, binding, word, () => false));
    const statement = descriptorExport(source)?.statement ?? source;
    note(target.path, source, statement, `export ${binding} becomes ${word}`);
  }
  if (path !== target.path && sources.has(path))
    return {
      code: "RELKIT_RENAME_TAKEN",
      message: `${path} exists already, so ${target.path} cannot move there. Rename or move that file first.`,
    };
  files.set(path, applyTextEdits(text, edits));
  edited.set(target.path, edits);
  if (path !== target.path) files.set(target.path, undefined);

  // Every other file: imports of the descriptor, the service's lists or maps, and handle paths.
  const context = { sources };
  const stem = (file: string) => posix.basename(file).slice(0, -suffix.length);
  for (const [file, content] of sources) {
    if (file === target.path || !/\.[cm]?[jt]sx?$/.test(file)) continue;
    const other = parseCodeSource(file, content);
    const changes: TextEdit[] = [];
    let local: string | undefined;
    for (const statement of other.statements) {
      // An import, or a barrel's `export { … } from`, of the descriptor's file.
      const declaration =
        ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
          ? statement
          : undefined;
      const specifier = declaration?.moduleSpecifier;
      if (declaration === undefined || specifier === undefined || !ts.isStringLiteral(specifier))
        continue;
      if (resolveSource(context, file, specifier.text) !== target.path) continue;
      if (path !== target.path) {
        const module = specifier.text.replace(
          `${stem(target.path)}${suffix.slice(0, -3)}`,
          `${stem(path)}${suffix.slice(0, -3)}`,
        );
        changes.push(replaceNode(other, specifier, JSON.stringify(module)));
        note(file, other, statement, `import from ${module}`);
      }
      if (ts.isExportDeclaration(declaration)) {
        const exported = declaration.exportClause;
        if (exported !== undefined && ts.isNamedExports(exported))
          for (const element of exported.elements)
            if ((element.propertyName ?? element.name).text === target.word)
              // The barrel keeps its public name, so files importing through it still resolve.
              changes.push(
                element.propertyName === undefined
                  ? replaceNode(other, element.name, `${word} as ${target.word}`)
                  : replaceNode(other, element.propertyName, word),
              );
        continue;
      }
      const named = declaration.importClause?.namedBindings;
      if (named === undefined || !ts.isNamedImports(named)) continue;
      for (const element of named.elements)
        if ((element.propertyName ?? element.name).text === target.word) {
          if (element.propertyName === undefined) local = element.name.text;
          else changes.push(replaceNode(other, element.propertyName, word));
        }
    }
    if (local !== undefined) {
      const service = file === `${target.folder}service.ts`;
      changes.push(...renameBinding(other, local, word, () => service));
      note(file, other, other, `${local} becomes ${word}`);
    }
    changes.push(...names(other, file, request, target, word, note));
    if (changes.length === 0) continue;
    files.set(file, applyTextEdits(content, changes));
    edited.set(file, changes);
  }
  const keyed = keyedBy(request.kind);
  return {
    target,
    ...(path === target.path ? {} : { move: { from: target.path, to: path } }),
    files,
    edits: edited,
    lines: lines.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    ...(keyed === undefined ? {} : { keyedBy: keyed }),
  };
}

/** A job's `name`, when it is the job's word. */
function jobName(source: CodeSource, from: string, to: string): TextEdit[] {
  const options = descriptorExport(source)?.call.arguments[0];
  if (
    descriptorExport(source)?.factory !== "defineJob" ||
    !options ||
    !ts.isObjectLiteralExpression(options)
  )
    return [];
  return options.properties.flatMap((property) =>
    ts.isPropertyAssignment(property) &&
    ts.isIdentifier(property.name) &&
    property.name.text === "name" &&
    ts.isStringLiteralLike(property.initializer) &&
    property.initializer.text === from
      ? [replaceNode(source, property.initializer, JSON.stringify(to))]
      : [],
  );
}
