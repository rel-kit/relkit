/**
 * Clears what a failed candidate import left in the runtime's module registry. After
 * a parse error Bun keeps the module that did not parse, and every project module the failed
 * import reached on the way to it, in its loader without listing them in the registry keys, and a
 * later import of any of them never settles: `relkit check` on Bun then waited for the evaluator's
 * 10 s timeout as soon as a second candidate imported the broken file. The one-shot evaluator child
 * calls this after each failed candidate; it walks the candidate's project imports (outside
 * `node_modules` and `.relkit`), and drops by path every reached file the registry does not list
 * as loaded, so the next import parses it again and fails with the same located errors. A module
 * that throws while it is evaluated stays listed, and Bun resolves a later import of its importers
 * as if they had loaded, with uninitialized exports; the files the failed import loaded are dropped
 * too, so every candidate that reaches the module reports its error, as on Node. Runtimes
 * without an evictable registry (Node) settle such imports on their own. The warm evaluator of
 * `relkit dev` does the same through its module reloader.
 */
import { readFileSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import type { RuntimeSourceLoader } from "relkit/runtime";
import { runtime } from "../../runtime/index.js";
import { importBuildErrors } from "./evaluator-build-errors.js";

/** Loaders for the source extensions whose imports are followed. */
const LOADERS: Readonly<Record<string, RuntimeSourceLoader>> = {
  ".ts": "ts",
  ".mts": "ts",
  ".cts": "ts",
  ".tsx": "tsx",
  ".js": "js",
  ".mjs": "js",
  ".cjs": "js",
  ".jsx": "jsx",
};

/**
 * Drops the modules a failed candidate import left unusable. It costs nothing until an import fails.
 * @param error - Native import rejection of the candidate.
 * @param candidate - Absolute candidate file.
 * @param projectRoot - Absolute project root.
 * @param succeeded - Absolute candidates imported before it, whose modules stay loaded. Without it
 * only a parse error is handled, for a caller that drops thrown modules itself.
 * @returns The absolute files dropped, sorted.
 */
export function discardFailedModules(
  error: unknown,
  candidate: string,
  projectRoot: string,
  succeeded?: readonly string[],
): readonly string[] {
  const registry = runtime.modules.registry;
  if (registry === undefined) return [];
  const { files } = importBuildErrors(error, projectRoot);
  if (files.length === 0 && succeeded === undefined) return [];
  const root = resolve(projectRoot);
  const loaded =
    files.length === 0
      ? reachedFiles(succeeded ?? [], new Set(), root, registry.scanImports)
      : new Set(registry.keys().map((key) => key.split("?", 1)[0] ?? key));
  const dropped = new Set([
    ...files,
    ...reachedFiles([candidate], loaded, root, registry.scanImports),
  ]);
  for (const key of registry.keys())
    if (dropped.has(key.split("?", 1)[0] ?? key)) registry.evict(key);
  for (const file of dropped) registry.evict(file);
  return [...dropped].sort();
}

/**
 * Follows the project imports of files.
 * @param from - Absolute files. @param excluded - Files not to enter. @param root - Project root.
 * @param scan - The registry's import scanner.
 * @returns The files and every project file they reach.
 */
function reachedFiles(
  from: readonly string[],
  excluded: ReadonlySet<string>,
  root: string,
  scan: (source: string, loader: RuntimeSourceLoader) => readonly string[],
): Set<string> {
  const seen = new Set<string>();
  const pending = [...from];
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (seen.has(file) || excluded.has(file) || !isApplicationFile(root, file)) continue;
    seen.add(file);
    pending.push(...importsOf(file, scan));
  }
  return seen;
}

/**
 * Resolves the imports of one module.
 * @param file - Absolute module path.
 * @param scan - The registry's import scanner.
 * @returns Absolute resolved dependencies; a file that does not parse, or a specifier that does
 * not resolve, contributes none.
 */
function importsOf(
  file: string,
  scan: (source: string, loader: RuntimeSourceLoader) => readonly string[],
): string[] {
  const loader = LOADERS[extname(file)];
  if (loader === undefined) return [];
  try {
    return scan(readFileSync(file, "utf8"), loader).flatMap((specifier) => {
      try {
        return [runtime.modules.resolve(specifier, dirname(file))];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

/**
 * Tells whether a file is application source below the root.
 * @param root - Absolute project root.
 * @param file - Absolute path without a query string.
 * @returns Whether it is below the root and outside `node_modules` and `.relkit`.
 */
function isApplicationFile(root: string, file: string): boolean {
  const prefix = root.endsWith(sep) ? root : `${root}${sep}`;
  if (!file.startsWith(prefix)) return false;
  const local = file.slice(prefix.length);
  return !local.includes(`node_modules${sep}`) && !local.startsWith(`.relkit${sep}`);
}
