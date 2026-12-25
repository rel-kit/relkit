/**
 * The files of the packages a check imports a service from (design D25, Labs). A module that
 * mounts one names its package with a bare specifier, which the import walk does not follow;
 * the package's manifest (name and version) and each `export.js` it builds (the export's contract)
 * join the check's inputs, so an upgraded package evaluates the check again even when it is linked or
 * the lockfile does not change. A project without an import reads nothing more: only modules whose
 * text, already read by the walk, names a mounting call are looked at, with the local modules they
 * import, so an export re-exported through a file of the application is found too.
 */
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { namesMountingCall } from "../compiler/mounting-calls.js";

/** Bare module specifiers of static imports and re-exports. */
const BARE = /from\s*["']([^"'./#][^"'\n]*)["']/gu;

/** Relative module specifiers of static imports and re-exports. */
const RELATIVE = /from\s*["'](\.{1,2}\/[^"'\n]*)["']/gu;

/**
 * Lists the input files of every package that a module imports a service from.
 * @param modules - Absolute paths of the modules the walk reached.
 * @param text - The walk's reader of a module's text.
 * @returns Absolute paths of each package's `package.json` and built `export.js` files.
 */
export function importedPackageFiles(
  modules: Iterable<string>,
  text: (file: string) => string,
): readonly string[] {
  const files = new Set<string>();
  const reached = new Set(modules);
  const pending = [...reached].filter((file) => namesMountingCall(text(file)));
  const seen = new Set(pending);
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    const source = text(file);
    // A local module the import reads, such as a file that re-exports the package, is read too.
    for (const match of source.matchAll(RELATIVE)) {
      const local = localModule(reached, dirname(file), match[1] ?? "");
      if (local !== undefined && !seen.has(local)) {
        seen.add(local);
        pending.push(local);
      }
    }
    for (const match of source.matchAll(BARE)) {
      const name = packageName(match[1] ?? "");
      if (name === "relkit" || name.startsWith("@relkit/")) continue;
      const directory = packageDirectory(dirname(file), name);
      if (directory === undefined) continue;
      files.add(join(directory, "package.json"));
      for (const exported of builtExports(directory)) files.add(exported);
    }
  }
  return [...files];
}

/** The module of the walk a relative specifier names, trying the extensions TypeScript allows. */
function localModule(
  reached: ReadonlySet<string>,
  from: string,
  specifier: string,
): string | undefined {
  const base = resolve(from, specifier);
  const stem = base.replace(/\.[cm]?js$/u, "");
  return [base, `${stem}.ts`, `${stem}.tsx`, `${stem}.mts`, join(base, "index.ts")].find((file) =>
    reached.has(file),
  );
}

/** The package a specifier names: `@scope/name` or `name`, without a subpath. */
function packageName(specifier: string): string {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? "");
}

/** Finds `node_modules/<name>` from a directory upwards, as Node resolution does. */
function packageDirectory(from: string, name: string): string | undefined {
  for (let directory = from; ; directory = dirname(directory)) {
    const entry = join(directory, "node_modules", name);
    if (existsSync(join(entry, "package.json"))) return entry;
    if (dirname(directory) === directory) return undefined;
  }
}

/** The `dist/services/<name>/export.js` files of a built package. */
function builtExports(directory: string): readonly string[] {
  const services = join(directory, "dist", "services");
  if (!existsSync(services)) return [];
  return readdirSync(services)
    .map((service) => join(services, service, "export.js"))
    .filter((file) => existsSync(file));
}
