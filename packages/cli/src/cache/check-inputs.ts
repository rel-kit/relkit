/**
 * The input files of a check and their digest (design D3, items 4 to 6). The list is a superset
 * of what the check reads: every file under `src` (the configuration loader fixes the source
 * pattern to `src/**\/*.ts`, and templates, routes and platform files live there too) with the
 * migration snapshots, which are dotfiles, the
 * configuration module, the files outside `src` that it or any `src` module imports (relative
 * specifiers and path aliases, see `check-imports.ts`), the `tsconfig` files of the
 * `extends` chain, `jsconfig.json`, `package.json`, `bunfig.toml` and the nearest lockfile. A
 * wider list can only cause a miss. Every file is hashed on every run; size and modification
 * time are not consulted.
 */
import { readFile } from "node:fs/promises";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { Array, Effect, Order } from "effect";
import { cliPromise, cliTry } from "../cli-errors.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { sha256, sha256Lines } from "./cache-hash.js";
import { IDENTITY_RECORD } from "./cache-paths.js";
import { scanImports } from "./check-imports.js";

/** Files in the project root that every check depends on, when they exist. */
const PROJECT_FILES = ["package.json", "jsconfig.json", "bunfig.toml", IDENTITY_RECORD] as const;

/** Lockfiles, looked for in the project root and then each parent directory. */
const LOCKFILES = [
  "bun.lock",
  "bun.lockb",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "yarn.lock",
] as const;

/** The digest of a check's inputs. */
export interface CheckInputs {
  /** Digest over the mode and each file's path and content hash. */
  readonly digest: string;
  /** Digest of the same files without the identity record, which the check itself rewrites. */
  readonly sources: string;
  /** Number of files the digest covers. */
  readonly files: number;
  /** Whether the configuration reads the environment where no view records it. */
  readonly wholeEnvironment: boolean;
  /** One `<root-relative path> <sha256>` line per input file, sorted by path. */
  readonly hashes: readonly string[];
}

/**
 * Hashes every input file of a check.
 * @param request - Absolute project root, the configuration module and the check mode.
 * @returns The digest and the number of files; a file that vanishes while hashing counts as
 *   absent, so the next run sees a change.
 */
export const checkInputsEffect = Effect.fn("Cache.checkInputs")(function* (request: {
  readonly projectRoot: string;
  readonly configPath?: string | undefined;
  readonly mode: string;
}) {
  const files = yield* CliFileSystem;
  const { projectRoot } = request;
  const sources = yield* files.files(projectRoot, ["src/**/*"]);
  const config = resolve(projectRoot, request.configPath ?? "relkit.config.ts");
  const scan = yield* cliTry("cache.imports", () => scanImports({ projectRoot, config, sources }));
  const extra = yield* cliTry("cache.inputFiles", () => [
    ...scan.outside,
    ...tsconfigChain(join(projectRoot, "tsconfig.json")),
    ...PROJECT_FILES.map((file) => join(projectRoot, file)).filter((file) => existsSync(file)),
    ...nearestLockfile(projectRoot),
    ...migrationSnapshots(projectRoot, sources),
  ]);
  const names = Array.dedupe([...sources, ...extra.map((file) => portable(projectRoot, file))]);
  const sorted = Array.sort(names, Order.String);
  const hashes = yield* Effect.forEach(sorted, (file) => fileHash(projectRoot, file), {
    concurrency: 16,
  });
  const authored = hashes.filter((line) => !line.startsWith(`${IDENTITY_RECORD} `));
  return {
    digest: sha256Lines([`mode ${request.mode}`, ...hashes]),
    sources: sha256Lines([`mode ${request.mode}`, ...authored]),
    files: sorted.length,
    wholeEnvironment: scan.wholeEnvironment,
    hashes,
  } satisfies CheckInputs;
});

/**
 * Hashes one file's bytes.
 * @param projectRoot - Absolute project root.
 * @param file - Root-relative path.
 * @returns `<path> <sha256>`, or `<path> absent` when the file cannot be read.
 */
function fileHash(projectRoot: string, file: string) {
  return cliPromise("cache.hashInput", (signal) =>
    readFile(join(projectRoot, file), { signal }),
  ).pipe(
    Effect.map((bytes) => `${file} ${sha256(bytes)}`),
    Effect.orElseSucceed(() => `${file} absent`),
  );
}

/**
 * The migration snapshots beside the migrations among the sources: dotfiles, which `src/**\/*`
 * skips, and which the check of imports reads.
 * @param projectRoot - Absolute project root.
 * @param sources - Root-relative source files.
 * @returns Absolute snapshot paths.
 */
function migrationSnapshots(projectRoot: string, sources: readonly string[]): readonly string[] {
  const folders = new Set(
    sources.filter((file) => /(?:^|\/)migrations\/[^/]+$/u.test(file)).map((file) => dirname(file)),
  );
  return [...folders].flatMap((folder) =>
    readdirSync(join(projectRoot, folder))
      .filter((file) => /^\.snapshot.*\.json$/u.test(file))
      .map((file) => join(projectRoot, folder, file)),
  );
}

/**
 * Follows a `tsconfig` file's relative `extends` entries.
 * @param file - Absolute `tsconfig` path.
 * @returns Every file of the chain that exists; package entries are covered by the lockfile.
 */
export function tsconfigChain(file: string): readonly string[] {
  const chain: string[] = [];
  let pending = [file];
  while (pending.length > 0) {
    const next = pending.filter((path) => existsSync(path) && !chain.includes(path));
    chain.push(...next);
    pending = next.flatMap((path) =>
      extendsOf(readFileSync(path, "utf8")).map((entry) => {
        const target = resolve(dirname(path), entry);
        return target.endsWith(".json") ? target : `${target}.json`;
      }),
    );
  }
  return chain;
}

/**
 * Reads the relative `extends` entries of a `tsconfig` text, which may hold comments.
 * @param text - File text.
 * @returns Relative entries, in order.
 */
function extendsOf(text: string): readonly string[] {
  const match = /"extends"\s*:\s*(\[[^\]]*\]|"[^"]*")/.exec(text);
  if (match === null) return [];
  return [...(match[1] ?? "").matchAll(/"([^"]*)"/g)]
    .map((entry) => entry[1] ?? "")
    .filter((entry) => entry.startsWith("."));
}

/**
 * Finds the lockfile of the project, or of the workspace it belongs to.
 * @param projectRoot - Absolute project root.
 * @returns The lockfiles of the nearest directory that has one.
 */
function nearestLockfile(projectRoot: string): readonly string[] {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const found = LOCKFILES.map((name) => join(directory, name)).filter((path) => existsSync(path));
    if (Array.isReadonlyArrayNonEmpty(found) || dirname(directory) === directory) return found;
  }
}

/**
 * Writes a path relative to the project root with forward slashes.
 * @param projectRoot - Absolute project root.
 * @param file - Absolute path.
 * @returns Portable relative path.
 */
function portable(projectRoot: string, file: string): string {
  return relative(projectRoot, file).replaceAll("\\", "/");
}
