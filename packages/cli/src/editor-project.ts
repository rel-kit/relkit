/**
 * What the editor plugin's hooks share about the project (design D19): the string at a caret, a
 * file's path from the project root, the authored sources the rename planner reads, a cache keyed
 * by the program, and the guard that keeps the host's answer when RelKit's part throws. tsserver
 * builds a new program after each edit, so a value cached per program is never stale for its text.
 */
import type ts from "./typescript-parser.js";
import type { EditorLog } from "./editor.types.js";

/** Marks a hook's answer as the host's own, so the guard asks the host. */
export const HOST: unique symbol = Symbol("host");

const sourcesByProgram = new WeakMap<ts.Program, ReadonlyMap<string, string>>();

/**
 * Computes a value once per program.
 * @typeParam T - The cached value.
 * @param cache - The cache of one kind of value.
 * @param program - The current program.
 * @param compute - Builds the value for a program not seen yet.
 * @returns The value of this program.
 */
export function perProgram<T>(
  cache: WeakMap<ts.Program, T>,
  program: ts.Program,
  compute: () => T,
): T {
  // `has` proves the entry exists; T may itself hold undefined, so `get` alone cannot tell.
  if (cache.has(program)) return cache.get(program) as T;
  const value = compute();
  cache.set(program, value);
  return value;
}

/**
 * Runs RelKit's part of a hook. A throw is logged and the host answers, so the editor never loses
 * the host's result to a RelKit failure.
 * @typeParam T - The hook's result.
 * @param log - Writes to the editor's log.
 * @param hook - The hook's name, for the log.
 * @param relkit - RelKit's answer, or `HOST` where it has none.
 * @param host - The host's answer.
 * @returns RelKit's answer, else the host's.
 */
export function relkitOrHost<T>(
  log: EditorLog,
  hook: string,
  relkit: () => T | typeof HOST,
  host: () => T,
): T {
  let answer: T | typeof HOST;
  try {
    answer = relkit();
  } catch (error) {
    const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
    log(`[relkit] ${hook} failed, so TypeScript's own result is used: ${detail}`);
    answer = HOST;
  }
  return answer === HOST ? host() : answer;
}

/**
 * Every authored file of the program under the project root, as the rename planner reads them.
 * @param program - The current program, with unsaved text.
 * @param root - Absolute project root with forward slashes.
 * @returns Text by project-relative path; declarations and packages are left out. Shared by every
 * hook of one program, so callers copy it before changing it.
 */
export function projectSources(program: ts.Program, root: string): ReadonlyMap<string, string> {
  return perProgram(sourcesByProgram, program, () => {
    const sources = new Map<string, string>();
    for (const source of program.getSourceFiles()) {
      const path = relativePath(source.fileName, root);
      if (source.isDeclarationFile || path === undefined || path.includes("node_modules/"))
        continue;
      sources.set(path, source.text);
    }
    return sources;
  });
}

/**
 * A file's path from the project root.
 * @param file - Absolute path.
 * @param root - Absolute project root with forward slashes.
 * @returns The relative path, or undefined outside the root.
 */
export function relativePath(file: string, root: string): string | undefined {
  const path = file.replace(/\\/g, "/");
  return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : undefined;
}

/**
 * The string literal that contains a position, if any.
 * @param typescript - The editor's TypeScript.
 * @param source - The file.
 * @param position - The caret.
 * @returns The innermost string literal around the caret.
 */
export function stringAt(
  typescript: typeof ts,
  source: ts.SourceFile,
  position: number,
): ts.StringLiteral | undefined {
  const visit = (node: ts.Node): ts.StringLiteral | undefined => {
    if (position < node.getStart(source) || position > node.getEnd()) return undefined;
    if (typescript.isStringLiteral(node)) return node;
    return typescript.forEachChild(node, visit);
  };
  return visit(source);
}
