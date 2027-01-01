/**
 * The seed of the development check worker (design D6, task 4.2 of `fast-start-and-build`). A
 * cached `relkit dev` start stores, with its whole result, what the evaluator produced for each
 * module and the watch index of the descriptors. The worker started after "Ready" takes them, so
 * it evaluates nothing until a file changes. Until a seeded module is imported again, the worker
 * finds what changed by content: every input file is compared with its hash at the lookup that
 * found the result, and a seeded module is evaluated again when its import closure holds a
 * changed file, so a helper that changed is seen although no seeded module was ever loaded.
 */
import { readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { sha256 } from "../cache/cache-hash.js";
import { dependentModules } from "../cache/check-imports.js";
import type { CachedSeed } from "../cache/cache.types.js";
import type {
  EvaluatorModuleResult,
  EvaluatorResponse,
} from "../compiler/discovery/evaluator-protocol.types.js";
import type { WatchDependencyIndex, WatchDescriptorDependency } from "../compiler/watch.types.js";
import type { DevCheckSeed } from "./dev-check.types.js";

/** What a seeded worker still relies on: the seed's modules and the hashes they were valid for. */
export interface SeedBaseline {
  readonly projectRoot: string;
  /** Root-relative path to the content hash the seeded modules now stand for. */
  readonly hashes: Map<string, string>;
  /** Root-relative path to the size and time the file had when last hashed. */
  readonly stats: Map<string, string>;
  /** Absolute paths of seeded modules not imported again yet. */
  readonly modules: Set<string>;
  /** Snapshots for the warm evaluator's first child; taken once. */
  pending: readonly EvaluatorModuleResult[] | undefined;
}

/**
 * Takes a seed message apart.
 * @param seed - Seed from the CLI process.
 * @returns The watch index and the baseline.
 */
export function acceptSeed(seed: DevCheckSeed): {
  readonly index: WatchDependencyIndex;
  readonly baseline: SeedBaseline;
} {
  const hashes = new Map(
    seed.hashes.map((line) => {
      const space = line.lastIndexOf(" ");
      return [line.slice(0, space), line.slice(space + 1)] as const;
    }),
  );
  return {
    index: indexOf(seed.watch),
    baseline: {
      projectRoot: seed.projectRoot,
      hashes,
      stats: new Map(),
      modules: new Set(seed.modules.map((module) => resolve(seed.projectRoot, module.file))),
      pending: seed.modules,
    },
  };
}

/**
 * Lists the input files whose content differs from the seed's and the modules the seed does not
 * have. The baseline then takes the new hashes, because the check that follows evaluates every
 * module they affect. Only a file whose size or modification time changed since it was last
 * hashed is hashed again.
 * @param baseline - The seed still relied on.
 * @param candidates - Modules the coming check evaluates, absolute or root-relative.
 * @returns Root-relative files.
 */
export function seedChanges(
  baseline: SeedBaseline,
  candidates: readonly string[],
): readonly string[] {
  // A module written after the seed has no hash yet, so the loop below reports it as changed.
  for (const candidate of candidates) {
    const file = rootRelative(baseline.projectRoot, resolve(baseline.projectRoot, candidate));
    if (!baseline.hashes.has(file)) baseline.hashes.set(file, "absent");
  }

  const changed: (readonly [string, string])[] = [];
  for (const [file, hash] of baseline.hashes) {
    const path = join(baseline.projectRoot, file);
    // A file whose size and time did not move since it was last hashed is not read again.
    const stat = currentStat(path);
    if (baseline.stats.get(file) === stat) continue;
    baseline.stats.set(file, stat);
    const current = currentHash(path);
    if (current !== hash) changed.push([file, current]);
  }

  for (const [file, current] of changed) baseline.hashes.set(file, current);
  return changed.map(([file]) => file);
}

/**
 * Adds to the changed files every module that must be evaluated with them: the descriptors that
 * name one of them, the seeded modules that import one, and the seeded modules they import. A
 * descriptor without an `id` has a new process-local one in each process, so a module evaluated
 * now must not meet a seeded snapshot of its import. Each added module can bring in more, so this
 * repeats until none is added.
 * @param changed - Root-relative changed files.
 * @param dependants - Lists the files whose descriptors name one in the given files.
 * @param baseline - The seed still relied on, or undefined when no module is seeded.
 * @returns Sorted root-relative files; none when nothing changed.
 */
export function evaluatedWith(
  changed: readonly string[],
  dependants: (files: readonly string[]) => readonly string[],
  baseline: SeedBaseline | undefined,
): readonly string[] {
  const files = new Set(changed);
  let size = 0;
  while (files.size > size) {
    size = files.size;
    for (const file of dependants([...files])) files.add(file);
    if (baseline !== undefined) for (const file of seededWith(baseline, files)) files.add(file);
  }
  return [...files].sort();
}

/**
 * Lists the seeded modules that import one of the files or that they import.
 * @param baseline - The seed still relied on.
 * @param files - Root-relative files the coming check evaluates.
 * @returns Root-relative modules, which can repeat some of the files.
 */
function seededWith(baseline: SeedBaseline, files: ReadonlySet<string>): readonly string[] {
  const evaluated = new Set([...files].map((file) => join(baseline.projectRoot, file)));
  return dependentModules({
    projectRoot: baseline.projectRoot,
    // A file that left the seed, or was never in it, can import a module still in it.
    candidates: [...new Set([...baseline.modules, ...evaluated])],
    changed: evaluated,
  }).map((file) => rootRelative(baseline.projectRoot, file));
}

/**
 * Writes a path as the seed's hashes and the watch index do.
 * @param projectRoot - Application root.
 * @param file - Absolute path.
 * @returns The path from the root, with forward slashes.
 */
function rootRelative(projectRoot: string, file: string): string {
  return relative(projectRoot, file).replaceAll("\\", "/");
}

/**
 * The seed a check can store: only after a pass that evaluated every module, with no failure
 * and no warning, so each snapshot stands alone.
 * @param response - The evaluator's response.
 * @param reimported - Modules this pass imported.
 * @param index - Watch index of the check.
 * @returns The seed, or undefined.
 */
export function storableSeed(
  response: EvaluatorResponse | undefined,
  reimported: readonly string[],
  index: WatchDependencyIndex | undefined,
): CachedSeed | undefined {
  if (response === undefined || index === undefined) return undefined;
  if (response.status !== "ok" || response.failures.length > 0) return undefined;
  if ((response.warnings ?? []).length > 0 || reimported.length !== response.modules.length)
    return undefined;
  return { modules: response.modules, watch: index.descriptors };
}

/**
 * Rebuilds a watch index from its descriptor entries, as `createWatchDependencyIndex` builds it.
 * @param entries - Stored entries, in index order.
 * @returns The index.
 */
function indexOf(entries: readonly WatchDescriptorDependency[]): WatchDependencyIndex {
  const sourceFiles = new Map<string, string[]>();
  const dependants = new Map<string, string[]>();
  for (const entry of entries) {
    sourceFiles.set(entry.sourceFile, [...(sourceFiles.get(entry.sourceFile) ?? []), entry.id]);
    for (const dependency of entry.dependencies)
      dependants.set(dependency, [...(dependants.get(dependency) ?? []), entry.id]);
  }
  return { descriptors: entries, sourceFiles, dependants };
}

/**
 * Reads a file's size and modification time.
 * @param file - Absolute path.
 * @returns `<mtime>:<size>`, or `absent`.
 */
function currentStat(file: string): string {
  try {
    const stats = statSync(file);
    return `${stats.mtimeMs}:${stats.size}`;
  } catch {
    return "absent";
  }
}

/**
 * Hashes a file's bytes.
 * @param file - Absolute path.
 * @returns The SHA-256, or `absent`.
 */
function currentHash(file: string): string {
  try {
    return sha256(readFileSync(file));
  } catch {
    return "absent";
  }
}
