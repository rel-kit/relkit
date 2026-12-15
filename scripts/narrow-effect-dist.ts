/**
 * Rewrites the `effect` barrel imports of a package's emitted JavaScript into the module each
 * name comes from, so loading the package does not load all of Effect. `relkit` and
 * `@relkit/cli` run it after `tsc -b`; `relkit dev` and `relkit check` load the CLI and its
 * `relkit` modules on every start (design D9 of `fast-start-and-build`).
 *
 * Only single-line named imports whose every name the barrel re-exports are rewritten, and the
 * replacement stays on the same line, so emitted source maps keep their positions.
 *
 * Usage: `bun ../../scripts/narrow-effect-dist.ts dist` from the package directory.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

/** The module of each name the barrel re-exports: a namespace or one value. */
interface BarrelName {
  readonly module: string;
  readonly namespace: boolean;
}

/**
 * Reads what the installed `effect` barrel re-exports, from the package directory's view.
 * @param packageDirectory - Package whose `effect` dependency is read.
 * @returns Re-exported names and where each comes from.
 */
export function barrelNames(packageDirectory: string): ReadonlyMap<string, BarrelName> {
  const require = createRequire(join(packageDirectory, "package.json"));
  const barrel = readFileSync(
    join(dirname(require.resolve("effect/package.json")), "dist/index.js"),
    "utf8",
  );
  const names = new Map<string, BarrelName>();
  for (const match of barrel.matchAll(/^export \* as (\w+) from "\.\/(\w+)\.js";/gmu))
    names.set(match[1]!, { module: match[2]!, namespace: true });
  for (const match of barrel.matchAll(/^export \{([^}]*)\} from "\.\/(\w+)\.js";/gmu))
    for (const name of match[1]!
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gmu, "")
      .split(",")
      .map((part) => part.trim()))
      if (/^\w+$/u.test(name)) names.set(name, { module: match[2]!, namespace: false });
  return names;
}

/**
 * Rewrites one emitted module's barrel imports.
 * @param source - Emitted JavaScript.
 * @param names - Barrel names from {@link barrelNames}.
 * @returns The module with each rewritable import replaced on its own line.
 */
export function narrowEffectBarrel(source: string, names: ReadonlyMap<string, BarrelName>): string {
  return source.replace(/^import \{([^}\n]*)\} from "effect";$/gmu, (statement, list: string) => {
    const imports = list
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "")
      .map((part) => /^(\w+)(?: as (\w+))?$/u.exec(part));
    if (imports.length === 0 || imports.some((one) => one === null || !names.has(one[1]!)))
      return statement;
    return imports
      .map((one) => {
        const [, name, local = name] = one!;
        const from = names.get(name!)!;
        return from.namespace
          ? `import * as ${local} from "effect/${from.module}";`
          : `import { ${name === local ? name : `${name} as ${local}`} } from "effect/${from.module}";`;
      })
      .join(" ");
  });
}

/**
 * Rewrites every emitted module under a directory in place.
 * @param directory - Emitted directory, relative to the working directory.
 * @returns How many modules changed.
 */
export function narrowEffectDist(directory: string): number {
  const root = resolve(directory);
  const names = barrelNames(process.cwd());
  let changed = 0;
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
    const file = join(entry.parentPath, entry.name);
    const source = readFileSync(file, "utf8");
    if (!source.includes('from "effect";')) continue;
    const narrowed = narrowEffectBarrel(source, names);
    if (narrowed === source) continue;
    writeFileSync(file, narrowed);
    changed += 1;
  }
  return changed;
}

if (import.meta.main) narrowEffectDist(process.argv[2] ?? "dist");
