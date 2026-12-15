/**
 * The build identity a cached check depends on (design D3 items 1 to 3, design D4): the cache
 * format, the runtime, the version and build identity of `relkit` and `@relkit/cli`, and a stamp
 * of every other dependency linked from outside the package store. The project root is not part
 * of it: a stored result names files relative to the root, so a project checked in the stage
 * directory `create-relkit` renames to its destination keeps its result.
 * A RelKit package's build writes `dist/build-id`, a hash of its emitted files, so a rebuilt
 * linked checkout is a new identity even though its version is not. Where that file is absent
 * (a package run from its sources) the package's code directory is stamped instead. A stamp
 * lists file names, sizes and modification times: the one place the cache trusts stamps, and
 * only for code the project does not own.
 */
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Array, Effect, Option, Order, pipe } from "effect";
import { cliTry } from "../cli-errors.js";
import { runtime } from "../runtime/index.js";
import { CACHE_FORMAT } from "./cache.schemas.js";
import { sha256Lines } from "./cache-hash.js";
import { readManifest, stampDirectory, stampPackage } from "./check-identity-stamps.js";

/** File a RelKit package build writes into its `dist`. */
export const BUILD_ID_FILE = "build-id";

/** Packages identified by version and build identity rather than by a stamp. */
const RELKIT_PACKAGES = new Set(["relkit", "@relkit/cli"]);

/** The identity of the code a check ran with. */
export interface CheckIdentity {
  /** Digest over the cache format, project root, runtime and package identities. */
  readonly digest: string;
  /** Dependencies linked from outside the package store, which were stamped. */
  readonly linked: number;
}

/**
 * Computes the identity for one project.
 * @param projectRoot - Absolute project root.
 * @returns The digest and how many linked packages were stamped.
 */
export const checkIdentityEffect = Effect.fn("Cache.checkIdentity")(function* (
  projectRoot: string,
) {
  return yield* cliTry("cache.identity", (): CheckIdentity => {
    const linked = linkedPackages(projectRoot);
    const parts = [
      `format ${CACHE_FORMAT}`,
      `runtime ${runtime.name} ${process.versions.bun ?? process.version}`,
      `@relkit/cli ${runningCliIdentity()}`,
      `relkit ${installedRelkitIdentity(projectRoot)}`,
      ...linked.map(([name, directory]) => `linked ${name} ${stampPackage(directory)}`),
    ];
    return { digest: sha256Lines(parts), linked: linked.length };
  });
});

let runningIdentity: string | undefined;

/**
 * Identifies the running CLI once per process: what its generated files depend on.
 * @returns Version and build identity, or version and a stamp of its source directory.
 */
export function runningCliIdentity(): string {
  runningIdentity ??= cliIdentity();
  return runningIdentity;
}

/**
 * Identifies the running CLI by its version and the build identity of the code it runs.
 * @returns Version and build identity, or version and a stamp of its source directory.
 */
function cliIdentity(): string {
  let directory = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(directory, "package.json")) && dirname(directory) !== directory)
    directory = dirname(directory);
  const code = dirname(fileURLToPath(import.meta.url))
    .split(sep)
    .includes("dist")
    ? join(directory, "dist")
    : join(directory, "src");
  return packageIdentity(directory, code);
}

/**
 * Identifies the `relkit` package the project resolves.
 * @param projectRoot - Absolute project root.
 * @returns Version and build identity, or `absent`.
 */
function installedRelkitIdentity(projectRoot: string): string {
  return Option.match(resolvePackage(projectRoot, "relkit"), {
    onNone: () => "absent",
    onSome: (directory) => packageIdentity(directory, join(directory, "dist")),
  });
}

/**
 * Reads a package's version and the build identity of its code directory.
 * @param directory - Package directory.
 * @param code - Directory holding the code that runs.
 * @returns `<version> <build-id>`, or `<version> stamp <stamp>` without a build identity.
 */
function packageIdentity(directory: string, code: string): string {
  const version = readManifest(join(directory, "package.json")).version;
  const buildId = join(code, BUILD_ID_FILE);
  if (!existsSync(buildId)) return `${version} stamp ${stampDirectory(code)}`;
  const identity = `${version} ${readFileSync(buildId, "utf8").trim()}`;
  // A checkout outside the package store can be rebuilt by `tsc -b` without a new build-id.
  return isStored(directory) ? identity : `${identity} stamp ${stampBuild(code)}`;
}

/**
 * Stamps a linked checkout's build output. `tsc -b` rewrites its build-info file whenever it
 * emits, so that file's stamp changes with every rebuild; walking the whole output (7,500 files
 * in `relkit`, about 90 ms) is the fallback when there is none (task 4.10 of
 * `fast-start-and-build`).
 * @param code - Directory holding the code that runs.
 * @returns The stamp of its build-info files, or of the whole directory.
 */
function stampBuild(code: string): string {
  const infos = readdirSync(code)
    .filter((name) => name.endsWith(".tsbuildinfo"))
    .sort();
  return infos.length === 0
    ? stampDirectory(code)
    : infos.map((name) => `${name} ${stampDirectory(join(code, name))}`).join(" ");
}

/**
 * Tells whether a package directory is an installed copy in a package store.
 * @param directory - Package directory, possibly reached through a link.
 * @returns True when its real path passes through a `node_modules` directory.
 */
function isStored(directory: string): boolean {
  return realpathSync(directory).split(sep).includes("node_modules");
}

/**
 * Lists the project's dependencies that resolve to a directory outside every package store.
 * @param projectRoot - Absolute project root.
 * @returns Name and real directory of each, sorted by name; RelKit's own packages excluded.
 */
function linkedPackages(projectRoot: string): readonly (readonly [string, string])[] {
  const manifestPath = join(projectRoot, "package.json");
  // A project without a manifest declares no dependency to link.
  if (!existsSync(manifestPath)) return [];
  const manifest = readManifest(manifestPath);
  const names = Array.flatMap(
    [
      manifest.dependencies,
      manifest.devDependencies,
      manifest.optionalDependencies,
      manifest.peerDependencies,
    ],
    (field) => Object.keys(field ?? {}),
  );
  return pipe(
    Array.dedupe(names),
    Array.filter((name) => !RELKIT_PACKAGES.has(name)),
    Array.sort(Order.String),
    Array.map((name) =>
      linkedDirectory(projectRoot, name).pipe(Option.map((real) => [name, real] as const)),
    ),
    Array.getSomes,
  );
}

/**
 * Finds where a dependency links to, when that is outside every package store.
 * @param projectRoot - Absolute project root.
 * @param name - Package name.
 * @returns The real directory, or none for an absent, copied or store-installed package.
 */
function linkedDirectory(projectRoot: string, name: string): Option.Option<string> {
  return pipe(
    resolvePackage(projectRoot, name),
    Option.filter((entry) => lstatSync(entry).isSymbolicLink()),
    Option.map((entry) => realpathSync(entry)),
    // A link into a package store (`node_modules/.bun/…`, `.pnpm/…`) is an installed package.
    Option.filter((real) => !isStored(real)),
  );
}

/**
 * Finds `node_modules/<name>` from the project root upwards, as Node resolution does.
 * @param projectRoot - Absolute project root.
 * @param name - Package name.
 * @returns The entry's path, which may be a link, or none.
 */
function resolvePackage(projectRoot: string, name: string): Option.Option<string> {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const entry = join(directory, "node_modules", name);
    if (existsSync(entry)) return Option.some(entry);
    if (dirname(directory) === directory) return Option.none();
  }
}
