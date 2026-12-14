/**
 * Rename in the editor (design D15, D19), planned by `relkit rename`'s own planner and reference
 * finder on the program's unsaved text. A name renames its `id`, its export and every reference:
 * the plan is made with a placeholder word, and each of its edits becomes a rename location where
 * the editor writes the word the developer types. A durable kind, and a rename that moves the
 * file or spells the word two ways, are refused with the `relkit rename` command that does it; a
 * descriptor the planner cannot find is left to the host. A descriptor file renamed by hand gets
 * the same plan's edits when its file name is its word, except module paths, which the host owns.
 */
import { descriptorWord } from "relkit/contracts";
import type ts from "./typescript-parser.js";
import { codeSyntax, parseCodeSource } from "./migration/code-parser.js";
import type { TextEdit } from "./migration/code-edits.js";
import { HOST, relativePath } from "./editor-project.js";
import { keyedBy } from "./rename/rename-identity.js";
import { planRename } from "./rename/rename-plan.js";
import { descriptorIdOf } from "./rename/rename-source.js";
import { descriptorsOf, kindOfFile } from "./rename/rename-target.js";
import type { RenameSite } from "./editor.types.js";

/** The word the plan is made with; the editor puts the typed word in its place. */
const PLACEHOLDER = "relkitEditorRenameWord";

/**
 * The rename locations of a site, or why the editor cannot rename it.
 * @param site - Where the rename starts.
 * @param options - The project's sources by relative path and the absolute project root.
 * @returns The locations, each replaced by the typed word; the message that refuses it; or `HOST`
 * when the planner finds no such descriptor (a project root the sources do not sit under).
 */
export function renameLocations(
  site: RenameSite,
  options: { readonly sources: ReadonlyMap<string, string>; readonly root: string },
): readonly ts.RenameLocation[] | { readonly message: string } | typeof HOST {
  const { sources, root } = options;
  const command = `relkit rename ${site.kind} ${site.name} <new name> --write`;
  const keyed = keyedBy(site.kind);
  if (keyed !== undefined)
    return {
      message: `${keyed}, so renaming ${site.name} changes what they route to. Run ${command} --accept-identity-change.`,
    };
  const plan = planRename(sources, {
    kind: site.kind,
    from: site.name,
    to: `${site.service}.${PLACEHOLDER}`,
  });
  if ("code" in plan)
    return plan.code === "RELKIT_RENAME_UNKNOWN" ? HOST : { message: plan.message };
  if (plan.move !== undefined)
    return {
      message: `${site.name} takes its word from its file name, and an editor rename cannot move a file. Rename ${plan.move.from} instead, or run ${command}.`,
    };
  const locations: ts.RenameLocation[] = [];
  for (const [path, edits] of plan.edits)
    for (const edit of edits) {
      const location = locationOf(sources.get(path) ?? "", edit, site.word);
      if (location === undefined)
        return {
          message: `Renaming ${site.name} writes its new word in two spellings, which an editor rename cannot do. Run ${command}.`,
        };
      locations.push({ fileName: `${root}/${path}`, ...location });
    }
  return locations;
}

/**
 * Turns one planned edit into a rename location: the old word's span, with the plan's text around
 * the placeholder as prefix and suffix.
 * @param text - The file's text.
 * @param edit - The planned edit, written with the placeholder.
 * @param word - The current word.
 * @returns The location, or undefined when the edit is not the word in one spelling.
 */
function locationOf(text: string, edit: TextEdit, word: string) {
  const parts = edit.text.split(PLACEHOLDER);
  if (parts.length !== 2) return undefined;
  const [before = "", after = ""] = parts;
  const old = text.slice(edit.start, edit.end);
  let head = 0;
  while (head < before.length && head < old.length && before[head] === old[head]) head += 1;
  let tail = 0;
  while (
    tail < after.length &&
    tail < old.length - head &&
    after[after.length - 1 - tail] === old[old.length - 1 - tail]
  )
    tail += 1;
  // What is left of the old text is the word itself, or nothing where the plan only inserts.
  const replaced = old.slice(head, old.length - tail);
  if (replaced !== word && replaced !== "") return undefined;
  const prefixText = before.slice(head);
  const suffixText = after.slice(0, after.length - tail);
  return {
    textSpan: { start: edit.start + head, length: replaced.length },
    ...(prefixText === "" ? {} : { prefixText }),
    ...(suffixText === "" ? {} : { suffixText }),
  };
}

/**
 * The reference edits of a descriptor file renamed by hand, when its file name is its word. Module
 * paths are left to the host, which resolves them; the plan writes only names.
 * @param program - The current program.
 * @param options - The project's sources by relative path, the absolute project root, and the
 * file's old and new absolute paths.
 * @returns Edits by file, in each file's current offsets; none when the file name decides nothing.
 */
export function fileRenameEdits(
  program: ts.Program,
  options: {
    readonly sources: ReadonlyMap<string, string>;
    readonly root: string;
    readonly from: string;
    readonly to: string;
  },
): readonly ts.FileTextChanges[] {
  const { root, from, to } = options;
  const oldPath = relativePath(from, root);
  const newPath = relativePath(to, root);
  if (oldPath === undefined || newPath === undefined) return [];
  // The program may already hold the file at its new path; the planner reads it at the old one.
  // The sources are shared by every hook of the program, so the planner gets its own copy.
  const sources = new Map(options.sources);
  const text = sources.get(oldPath) ?? sources.get(newPath);
  sources.delete(newPath);
  const kind = text === undefined ? undefined : kindOfFile(oldPath, text);
  if (text === undefined || kind === undefined || kindOfFile(newPath, text) !== kind) return [];
  sources.set(oldPath, text);
  if (descriptorIdOf(parseCodeSource(oldPath, text)) !== undefined) return [];
  const target = descriptorsOf(sources, kind).find((entry) => entry.path === oldPath);
  const word = descriptorWord({ file: newPath });
  if (target === undefined || word === target.word) return [];
  const plan = planRename(sources, {
    kind,
    from: `${target.service}.${target.word}`,
    to: `${target.service}.${word}`,
  });
  if ("code" in plan) return [];
  const moved = program.getSourceFile(to) === undefined ? from : to;
  return [...plan.edits].flatMap(([path, edits]) => {
    const names = withoutModulePaths(path, sources.get(path) ?? "", edits);
    if (names.length === 0) return [];
    return [
      {
        fileName: path === oldPath ? moved : `${root}/${path}`,
        textChanges: names.map((edit) => ({
          span: { start: edit.start, length: edit.end - edit.start },
          newText: edit.text,
        })),
      },
    ];
  });
}

/**
 * Drops the edits of import and export module paths: the host's file rename writes them from the
 * resolved path, where the plan only guesses the file name from the word.
 * @param path - The file's project-relative path.
 * @param text - Its text.
 * @param edits - The plan's edits of the file.
 * @returns The edits that write names.
 */
function withoutModulePaths(
  path: string,
  text: string,
  edits: readonly TextEdit[],
): readonly TextEdit[] {
  const source = parseCodeSource(path, text);
  const specifiers = new Set(
    source.statements.flatMap((statement) => {
      const isModule =
        codeSyntax.isImportDeclaration(statement) || codeSyntax.isExportDeclaration(statement);
      const specifier = isModule ? statement.moduleSpecifier : undefined;
      return specifier === undefined ? [] : [specifier.getStart(source)];
    }),
  );
  return edits.filter((edit) => !specifiers.has(edit.start));
}

/**
 * Adds the plan's edits to the host's, leaving out an edit the host already makes in its place
 * (an import's module path).
 * @param host - The host's file-rename edits.
 * @param ours - The rename plan's edits.
 * @returns Both, one entry per file.
 */
export function mergeFileEdits(
  host: readonly ts.FileTextChanges[],
  ours: readonly ts.FileTextChanges[],
): readonly ts.FileTextChanges[] {
  const merged = new Map(host.map((entry) => [entry.fileName, { ...entry }]));
  for (const entry of ours) {
    const existing = merged.get(entry.fileName);
    const taken = existing?.textChanges ?? [];
    const added = entry.textChanges.filter(
      ({ span }) =>
        !taken.some(
          (change) =>
            span.start < change.span.start + change.span.length &&
            change.span.start < span.start + span.length,
        ),
    );
    merged.set(entry.fileName, { ...(existing ?? entry), textChanges: [...taken, ...added] });
  }
  return [...merged.values()];
}
