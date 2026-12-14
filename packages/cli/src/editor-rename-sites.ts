/**
 * Where an editor rename starts (design D15, D19): a string that spells a `Relkit.Names` entry, or
 * the export of a descriptor file under its word. Reads the project's sources as `relkit rename`'s
 * planner takes them (`editor-project.ts`), so the editor plans on unsaved text too.
 */
import type ts from "./typescript-parser.js";
import { relativePath, stringAt } from "./editor-project.js";
import { namedDescriptors, REGISTRY_KINDS } from "./editor-names.js";
import { descriptorsOf, kindOfFile } from "./rename/rename-target.js";
import type { RenameSite } from "./editor.types.js";

/**
 * The rename that starts at a position, if the plugin handles it.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param options - The project's sources by relative path, the absolute project root, the file the
 * editor asks about and the caret.
 * @returns The site, or undefined to leave the rename to the host.
 */
export function renameSiteAt(
  typescript: typeof ts,
  program: ts.Program,
  options: {
    readonly sources: ReadonlyMap<string, string>;
    readonly root: string;
    readonly file: string;
    readonly position: number;
  },
): RenameSite | undefined {
  const { sources, root, position } = options;
  const source = program.getSourceFile(options.file);
  if (source === undefined) return undefined;
  const literal = stringAt(typescript, source, position);
  if (literal !== undefined) return nameSite(typescript, program, source, literal);
  const path = relativePath(source.fileName, root);
  const kind = path === undefined ? undefined : kindOfFile(path, source.text);
  const identifier = exportNameAt(typescript, source, position);
  if (kind === undefined || identifier === undefined) return undefined;
  const target = descriptorsOf(sources, kind).find((entry) => entry.path === path);
  // An export under another word is a plain binding; the host renames it.
  if (target === undefined || target.word !== identifier.text) return undefined;
  return {
    kind,
    name: `${target.service}.${target.word}`,
    service: target.service,
    word: target.word,
    triggerSpan: { start: identifier.getStart(source), length: identifier.text.length },
  };
}

/**
 * The site of a string that spells a name: the word after the service.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param source - The file that holds the string.
 * @param literal - The string.
 * @returns The site, or undefined when the string names no renamed kind.
 */
function nameSite(
  typescript: typeof ts,
  program: ts.Program,
  source: ts.SourceFile,
  literal: ts.StringLiteral,
): RenameSite | undefined {
  const named = namedDescriptors(typescript, program, literal).find(
    (entry) => (REGISTRY_KINDS[entry.registry] ?? []).length > 0,
  );
  if (named === undefined) return undefined;
  const defining = named.declaration.getSourceFile();
  const kind =
    kindOfFile(defining.fileName, defining.text) ?? (REGISTRY_KINDS[named.registry] ?? [])[0];
  if (kind === undefined) return undefined;
  const dot = named.name.lastIndexOf(".");
  const service = named.name.slice(0, dot);
  const word = named.name.slice(dot + 1);
  const start = literal.getStart(source) + 1 + dot + 1;
  return { kind, name: named.name, service, word, triggerSpan: { start, length: word.length } };
}

/**
 * The name of an exported top-level `const` at a position.
 * @param typescript - The editor's TypeScript.
 * @param source - The file.
 * @param position - The caret.
 * @returns The exported name under the caret, if any.
 */
function exportNameAt(
  typescript: typeof ts,
  source: ts.SourceFile,
  position: number,
): ts.Identifier | undefined {
  for (const statement of source.statements) {
    if (!typescript.isVariableStatement(statement)) continue;
    const exported = statement.modifiers?.some(
      (modifier) => modifier.kind === typescript.SyntaxKind.ExportKeyword,
    );
    if (exported !== true) continue;
    for (const { name } of statement.declarationList.declarations)
      if (
        typescript.isIdentifier(name) &&
        position >= name.getStart(source) &&
        position <= name.getEnd()
      )
        return name;
  }
  return undefined;
}
