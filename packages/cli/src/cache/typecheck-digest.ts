/**
 * The type-check digest of design D10: the check's key (build identity and input digest), the
 * mode, and the content hash of every file the compiler could read: each file under the project
 * root with a `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs` or `.json` extension
 * outside `node_modules`, `.git`, `.relkit` (the generated directory included) and the build
 * output and its stages, and each file outside the root those import or reference. The generated
 * directory is hashed as it is on disk, so the digest names what the compiler type-checks
 * against; `relkit check` publishes after its type-check, so a check whose artifacts changed
 * stores no verdict and the next one, which type-checks against them, does. It is wider than what the compiler reads: it can cause an unneeded type-check, never a
 * skipped one. Where it cannot cover the compiler's reads (a configuration that reaches outside
 * the root, a linked directory inside it, a generated directory outside it) there is no digest
 * and the type-check runs. The walk reads the tree with `node:fs` synchronously, as the check's
 * own input inventory does.
 */
import { readdirSync, statSync, type Dirent } from "node:fs";
import { readFile } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { Array, Effect, Option, Order } from "effect";
import { cliPromise, cliTry } from "../cli-errors.js";
import { GENERATED_ARTIFACT_FILES } from "../compiler/index.js";
import { sha256, sha256Lines } from "./cache-hash.js";
import { importClosure } from "./check-imports.js";
import { typecheckReachesOutside } from "./typecheck-reach.js";
import type { TypecheckDigestRequest } from "./typecheck-cache.types.js";

/** Extensions of the files a type-check may read. */
const SOURCE = /\.(?:[cm]?tsx?|[cm]?jsx?|json)$/u;

/** Files whose imports are followed. */
const SCRIPT = /\.(?:[cm]?[jt]sx?)$/u;

/** Directories never hashed, at any depth. */
const SKIPPED = new Set(["node_modules", ".git"]);

/** Prefix of the stage directories `relkit build` fills beside its output. */
const BUILD_STAGE = ".relkit-build-";

/**
 * Files of the generated directory left out: the configuration wrapper the type-check writes
 * from `tsconfig.json`, already covered, and the diagnostics the type-check itself decides.
 */
const UNHASHED = new Set(["tsconfig.check.json", GENERATED_ARTIFACT_FILES.diagnostics]);

/** Root-relative directories the walk treats specially. */
interface WalkPlan {
  /** The generated directory, hashed without its dot entries and its configuration wrapper. */
  readonly generated: string;
  /** The build output, not hashed; undefined when it is not under the root. */
  readonly build: string | undefined;
}

/**
 * Computes the type-check digest of the current files.
 * @param request - Project, mode, check key, generated directory and build output.
 * @returns The digest, or none when the configuration reaches outside the root, the generated
 *   directory lies outside it, or the tree holds a linked directory; a file that vanishes while
 *   hashing is hashed as absent.
 */
export const typecheckDigestEffect = Effect.fn("Cache.typecheckDigest")(function* (
  request: TypecheckDigestRequest,
) {
  const { projectRoot } = request;
  const generated = inside(projectRoot, request.generatedDirectory);
  if (generated === undefined) return Option.none<string>();
  if (yield* cliTry("cache.typecheckReach", () => typecheckReachesOutside(projectRoot)))
    return Option.none<string>();
  const plan: WalkPlan = {
    generated,
    build:
      request.buildDirectory === undefined
        ? undefined
        : inside(projectRoot, request.buildDirectory),
  };
  const maybeFiles = yield* cliTry("cache.typecheckFiles", () => typecheckFiles(projectRoot, plan));
  if (Option.isNone(maybeFiles)) return Option.none<string>();
  const hashes = yield* Effect.forEach(maybeFiles.value, (file) => fileHash(projectRoot, file), {
    concurrency: 16,
  });
  return Option.some(
    sha256Lines([
      "typecheck 2",
      `mode ${request.mode}`,
      `identity ${request.identity}`,
      `sources ${request.sources}`,
      ...hashes,
    ]),
  );
});

/**
 * Lists the files the digest covers: those under the root and those outside it they reach.
 * @param projectRoot - Absolute project root.
 * @param plan - The generated directory and the build output.
 * @returns Sorted paths, root-relative inside the root and absolute outside it, or none when a
 *   linked directory makes the tree unknown.
 */
function typecheckFiles(projectRoot: string, plan: WalkPlan): Option.Option<readonly string[]> {
  const found: string[] = [];
  const pending = [""];
  for (let local = pending.pop(); local !== undefined; local = pending.pop())
    for (const entry of entries(join(projectRoot, local))) {
      const path = local === "" ? entry.name : `${local}/${entry.name}`;
      if (skipped(path, entry, plan)) continue;
      // A linked directory may lead anywhere; the compiler could read it, the digest cannot.
      if (entry.isSymbolicLink() && isDirectory(projectRoot, path)) return Option.none();
      if (entry.isDirectory()) pending.push(path);
      else if (SOURCE.test(entry.name)) found.push(path);
    }
  const scripts = found.filter((path) => SCRIPT.test(path)).map((path) => join(projectRoot, path));
  const reached = [...importClosure(projectRoot, scripts)].filter(
    (file) => inside(projectRoot, file) === undefined,
  );
  return Option.some(Array.sort([...found, ...reached], Order.String));
}

/**
 * Tells whether a path is left out of the digest.
 * @param path - Root-relative path.
 * @param entry - Its directory entry.
 * @param plan - The generated directory and the build output.
 * @returns True for dependencies, Git data, build stages and output, `.relkit` outside the
 *   generated directory, the generated directory's dot entries and its configuration wrapper.
 */
function skipped(path: string, entry: Dirent, plan: WalkPlan): boolean {
  if (SKIPPED.has(entry.name) || entry.name.startsWith(BUILD_STAGE)) return true;
  if (path === plan.build) return true;
  const { generated } = plan;
  if (path === generated || generated.startsWith(`${path}/`)) return false;
  if (path.startsWith(`${generated}/`)) {
    const local = path.slice(generated.length + 1);
    return entry.name.startsWith(".") || UNHASHED.has(local);
  }
  return path === ".relkit" || path.startsWith(".relkit/");
}

/**
 * Places an absolute path relative to the project root.
 * @param projectRoot - Absolute project root.
 * @param path - Absolute path.
 * @returns The root-relative path with `/` separators, or undefined outside the root.
 */
function inside(projectRoot: string, path: string): string | undefined {
  const local = relative(projectRoot, path);
  if (local.startsWith("..") || isAbsolute(local)) return undefined;
  return local.replaceAll("\\", "/");
}

/** Reads a directory's entries; a directory that vanished has none. */
function entries(directory: string): readonly Dirent[] {
  try {
    return readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
}

/** Tells whether a link leads to a directory. */
function isDirectory(projectRoot: string, path: string): boolean {
  try {
    return statSync(join(projectRoot, path)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Hashes one file's bytes.
 * @param projectRoot - Absolute project root.
 * @param file - Root-relative path, or an absolute one outside the root.
 * @returns `<path> <sha256>`, or `<path> absent` when the file cannot be read.
 */
function fileHash(projectRoot: string, file: string) {
  const path = isAbsolute(file) ? file : join(projectRoot, file);
  return cliPromise("cache.hashTypecheckInput", (signal) => readFile(path, { signal })).pipe(
    Effect.map((bytes) => `${file} ${sha256(bytes)}`),
    Effect.orElseSucceed(() => `${file} absent`),
  );
}
