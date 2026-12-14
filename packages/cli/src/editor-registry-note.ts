/**
 * The note on an unknown name (design D19). The compiler reports a name the generated registry does
 * not hold as its own error; when a descriptor file is newer than the registry, the name may be
 * new, and the plugin adds a note at the same string saying which file and how to update the
 * registry. The note is a message among the suggestion diagnostics, never an error.
 */
import type ts from "./typescript-parser.js";
import { perProgram, relativePath, stringAt } from "./editor-project.js";
import { kindOfFile } from "./rename/rename-target.js";
import type { EditorProject } from "./editor.types.js";

/** The diagnostic code of the note. */
export const REGISTRY_NOTE_DIAGNOSTIC = 99003;

/** The shape of a name: `<service>.<word>`. */
const NAME = /^[a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9-]*$/;

/** The registry and the descriptor files of each program, by absolute and relative path. */
const filesByProgram = new WeakMap<
  ts.Program,
  {
    readonly registry: string | undefined;
    readonly descriptors: readonly (readonly [string, string])[];
  }
>();

/**
 * Notes on the compiler's errors at names, when the registry is older than a descriptor file.
 * @param typescript - The editor's TypeScript.
 * @param source - The file.
 * @param options - The current program, the host's semantic diagnostics of the file, and the
 * project root and file times.
 * @returns One note per error on a name; none while the registry is current.
 */
export function staleRegistryNotes(
  typescript: typeof ts,
  source: ts.SourceFile,
  options: {
    readonly program: ts.Program;
    readonly errors: readonly ts.Diagnostic[];
    readonly project: EditorProject;
  },
): readonly ts.DiagnosticWithLocation[] {
  const { program, errors, project } = options;
  const names = errors.flatMap((error) => {
    if (error.category !== typescript.DiagnosticCategory.Error || error.start === undefined)
      return [];
    const literal = stringAt(typescript, source, error.start);
    return literal !== undefined && NAME.test(literal.text) ? [literal] : [];
  });
  if (names.length === 0) return [];
  const newer = newerDescriptor(program, project);
  if (newer === undefined) return [];
  return [...new Set(names)].map((literal) => ({
    file: source,
    start: literal.getStart(source),
    length: literal.getWidth(source),
    category: typescript.DiagnosticCategory.Message,
    code: REGISTRY_NOTE_DIAGNOSTIC,
    source: "relkit",
    messageText: `The generated registry is older than ${newer}, so this name may be new. Run relkit check, or keep relkit dev running, to update the registry.`,
  }));
}

/**
 * The newest descriptor file changed after the generated registry. The file list is read once per
 * program; the times are read on each call, since saving a file changes its time and not the
 * program.
 * @param program - The current program.
 * @param project - The project root and file times.
 * @returns Its project-relative path, or undefined when the registry is current or absent.
 */
function newerDescriptor(program: ts.Program, project: EditorProject): string | undefined {
  const { registry, descriptors } = perProgram(filesByProgram, program, () => {
    const files = program.getSourceFiles();
    return {
      registry: files.find((file) => file.fileName.endsWith("/context-registry.d.ts"))?.fileName,
      descriptors: files.flatMap((file) => {
        const path = relativePath(file.fileName, project.root);
        if (file.isDeclarationFile || path === undefined || path.includes("node_modules/"))
          return [];
        return kindOfFile(path, file.text) === undefined ? [] : [[file.fileName, path] as const];
      }),
    };
  });
  const generated = registry === undefined ? undefined : project.modifiedTime(registry);
  if (generated === undefined) return undefined;
  let newest: { readonly path: string; readonly time: number } | undefined;
  for (const [file, path] of descriptors) {
    const time = project.modifiedTime(file)?.getTime();
    if (time !== undefined && time > generated.getTime() && time > (newest?.time ?? 0))
      newest = { path, time };
  }
  return newest?.path;
}
