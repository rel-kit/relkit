/**
 * Fails when a declaration reachable from a Core entry point names a `@mikro-orm/*` type, so a
 * MikroORM version, a major included, moves inside RelKit without changing what an application
 * compiles against (design D12 of `stabilize-database-and-release-1-0`).
 *
 * A Core entry point is an export subpath of a published Core package that an application imports.
 * The entry points only RelKit's own packages import are not scanned on their own
 * (`firstPartyExports` and `ORM_PORTS`), but a Core declaration that takes a type from one of them
 * is followed into it, so MikroORM cannot reach an application through them either.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { firstPartyExports } from "./first-party-exports.js";
import { readPackageTiers } from "./maturity-packages.js";
import { declarationLinks, type DeclarationLink } from "./orm-declaration-links.js";

/**
 * Entry points that carry MikroORM between RelKit's own packages: the generated server and the
 * driver packages open a database through them, and an application does not import them.
 */
export const ORM_PORTS: ReadonlySet<string> = new Set([
  "@relkit/mongodb/database",
  "@relkit/mysql/database",
  "@relkit/postgres/database",
  "relkit/database/server",
  "relkit/runtime/bun/sqlite",
  "relkit/runtime/node/sqlite",
]);

/** A MikroORM type that a Core entry point reaches. */
export interface OrmLeak {
  /** Import specifier of the Core entry point, such as `relkit/database/migrations`. */
  readonly entry: string;
  /** Repository-relative declaration file that names the type. */
  readonly file: string;
  /** The MikroORM package and the names taken from it, such as `@mikro-orm/core: EntitySchema`. */
  readonly type: string;
}

interface Manifest {
  readonly name: string;
  readonly exports?: Readonly<Record<string, { readonly types?: string } | string>>;
}

const ALL = "*";

/** Reads the declaration target of every export subpath of one package.
 * @param root - Repository root. @param directory - Package directory, relative to the root.
 * @returns Specifier and absolute declaration file of each export that has one. */
function packageEntries(root: string, directory: string): Map<string, string> {
  const manifest = JSON.parse(
    readFileSync(join(root, directory, "package.json"), "utf8"),
  ) as Manifest;
  const entries = new Map<string, string>();
  for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
    const types = typeof target === "string" ? undefined : target.types;
    if (!types?.endsWith(".d.ts") || subpath.includes("*")) continue;
    const specifier = manifest.name + (subpath === "." ? "" : subpath.slice(1));
    entries.set(specifier, resolve(root, directory, types));
  }
  return entries;
}

/** Resolves an import of a declaration file to another declaration file of the workspace.
 * @param from - Importing file. @param specifier - Its module specifier.
 * @param workspace - Declaration file of every workspace entry point.
 * @returns The file, or undefined for a module outside the workspace. */
function resolveDeclaration(
  from: string,
  specifier: string,
  workspace: ReadonlyMap<string, string>,
): string | undefined {
  if (!specifier.startsWith(".")) return workspace.get(specifier);
  const stem = resolve(from, "..", specifier.replace(/\.(?:m?js|cjs)$/u, ""));
  return [`${stem}.d.ts`, join(stem, "index.d.ts")].find(existsSync);
}

/**
 * Lists every MikroORM type reachable from one entry point. A named import is followed to the file
 * that declares the name, through re-exports, so an entry point reaches only what its own names use.
 * @param root - Repository root, for relative paths. @param entry - The entry's specifier.
 * @param file - Its declaration file. @param workspace - Every workspace entry point.
 * @returns One leak per file and MikroORM package.
 */
export function ormLeaksOf(
  root: string,
  entry: string,
  file: string,
  workspace: ReadonlyMap<string, string>,
): OrmLeak[] {
  const leaks = new Map<string, OrmLeak>();
  const visited = new Set<string>();
  const pending: Array<readonly [string, string]> = [[file, ALL]];
  const follow = (from: string, link: DeclarationLink, names: readonly string[]): void => {
    if (/^@mikro-orm\//u.test(link.specifier)) {
      const type = `${link.specifier}: ${names.join(", ")}`;
      const path = relative(root, from);
      leaks.set(`${path}|${type}`, { entry, file: path, type });
      return;
    }
    const target = resolveDeclaration(from, link.specifier, workspace);
    if (target) for (const name of names) pending.push([target, name]);
  };
  while (pending.length > 0) {
    const [current, name] = pending.pop() as readonly [string, string];
    if (visited.has(`${current}|${name}`) || visited.has(`${current}|${ALL}`)) continue;
    visited.add(`${current}|${name}`);
    if (!existsSync(current)) throw new Error(`Missing declaration: ${relative(root, current)}`);
    const links = declarationLinks(current, readFileSync(current, "utf8"));
    let found = name === ALL || links.declared.has(name);
    for (const link of links.reexports) {
      if (name === ALL)
        follow(
          current,
          link,
          link.names.map((item) => item.source),
        );
      else {
        const match = link.names.find((item) => item.exported === name);
        if (match) follow(current, link, [match.source]);
        found ||= match !== undefined;
      }
    }
    // A name no named re-export provides is declared here or behind an `export *`.
    for (const link of links.stars) follow(current, link, [found ? ALL : name].slice(0, 1));
    if (name === ALL || links.declared.has(name))
      for (const link of links.imports)
        follow(
          current,
          link,
          link.names.map((item) => item.source),
        );
  }
  return [...leaks.values()];
}

/**
 * Scans the emitted declarations of every Core entry point of the published packages.
 * @param root - Repository root. @param exempt - Entry points left out, by specifier.
 * @returns Every MikroORM type a Core entry point reaches, and the number of entries scanned.
 */
export function scanOrmDeclarations(
  root: string,
  exempt: ReadonlySet<string> = new Set(),
): { readonly leaks: OrmLeak[]; readonly entries: number } {
  const tiers = readPackageTiers(root);
  const directories = [...new Set(tiers.map((item) => item.directory))];
  const workspace = new Map<string, string>();
  for (const directory of directories)
    for (const [specifier, file] of packageEntries(root, directory)) workspace.set(specifier, file);
  const labs = tiers.filter((item) => item.tier !== "core");
  const isLabs = (specifier: string): boolean =>
    labs.some((item) =>
      item.area === undefined
        ? specifier === item.name || specifier.startsWith(`${item.name}/`)
        : specifier === `relkit/${item.area}` || specifier.startsWith(`relkit/${item.area}/`),
    );
  const entries = [...workspace].filter(
    ([specifier]) =>
      !isLabs(specifier) &&
      !firstPartyExports.has(specifier) &&
      !ORM_PORTS.has(specifier) &&
      !exempt.has(specifier),
  );
  const leaks = entries.flatMap(([specifier, file]) =>
    ormLeaksOf(root, specifier, file, workspace),
  );
  leaks.sort((left, right) =>
    `${left.entry}|${left.file}|${left.type}`.localeCompare(
      `${right.entry}|${right.file}|${right.type}`,
    ),
  );
  return { leaks, entries: entries.length };
}

/**
 * Orders package directories so each comes after the workspace packages it depends on at run time
 * (a dev dependency or an optional peer can form a cycle and is not followed): `tsc -b`
 * follows project references only, and a package resolves another's types from its build.
 * @param root - Repository root. @param directories - Package directories.
 * @returns The directories, dependencies first.
 */
export function dependencyOrder(root: string, directories: readonly string[]): string[] {
  type Manifest = {
    readonly name?: string;
    readonly dependencies?: Record<string, string>;
    readonly peerDependencies?: Record<string, string>;
    readonly peerDependenciesMeta?: Record<string, { readonly optional?: boolean }>;
  };
  const manifest = (directory: string): Manifest =>
    JSON.parse(readFileSync(join(root, directory, "package.json"), "utf8")) as Manifest;
  const byName = new Map(directories.map((directory) => [manifest(directory).name, directory]));
  const ordered: string[] = [];
  const visit = (directory: string, seen: Set<string>): void => {
    if (ordered.includes(directory) || seen.has(directory)) return;
    seen.add(directory);
    const own = manifest(directory);
    const peers = Object.keys(own.peerDependencies ?? {}).filter(
      (name) => own.peerDependenciesMeta?.[name]?.optional !== true,
    );
    for (const name of [...Object.keys(own.dependencies ?? {}), ...peers]) {
      const dependency = byName.get(name);
      if (dependency !== undefined) visit(dependency, seen);
    }
    ordered.push(directory);
  };
  for (const directory of directories) visit(directory, new Set());
  return ordered;
}

/** Emits the declarations the scan reads, so it never judges a stale build.
 * @param root - Repository root. @returns Completion; throws when the compiler fails. */
async function emitDeclarations(root: string): Promise<void> {
  const directories = dependencyOrder(root, [
    ...new Set(readPackageTiers(root).map((item) => item.directory)),
  ]);
  const child = Bun.spawn(
    [process.execPath, "x", "tsc", "-b", ...directories, "--pretty", "false"],
    {
      cwd: root,
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const exitCode = await child.exited;
  if (exitCode !== 0) throw new Error(`Declaration emission failed with exit code ${exitCode}`);
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  try {
    await emitDeclarations(root);
    const { leaks, entries } = scanOrmDeclarations(root);
    for (const leak of leaks)
      console.error(`${leak.entry} [mikro-orm-type] ${leak.type} (${leak.file})`);
    if (leaks.length > 0)
      throw new Error(
        `${leaks.length} declaration(s) reachable from a Core entry point name a MikroORM type. Declare a RelKit type in its place.`,
      );
    console.log(`MikroORM declaration scan passed (${entries} Core entry points).`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
