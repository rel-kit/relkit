/** The order in which workspace packages build, so each finds the declarations of the ones it imports. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Orders package directories so each comes after the workspace packages it depends on at run time
 * (a dev dependency is not followed, nor an optional peer that depends back on it): `tsc -b`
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
  const dependsOn = (directory: string | undefined, name: string | undefined): boolean => {
    const own = directory === undefined ? {} : manifest(directory);
    return (
      name !== undefined && (own.dependencies?.[name] ?? own.peerDependencies?.[name]) !== undefined
    );
  };
  const ordered: string[] = [];
  const visit = (directory: string, seen: Set<string>): void => {
    if (ordered.includes(directory) || seen.has(directory)) return;
    seen.add(directory);
    const own = manifest(directory);
    // An optional peer that depends back on this package is built after it.
    const peers = Object.keys(own.peerDependencies ?? {}).filter(
      (name) =>
        own.peerDependenciesMeta?.[name]?.optional !== true ||
        !dependsOn(byName.get(name), own.name),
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
