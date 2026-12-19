/**
 * The files a check's modules import from outside `src`. The walk starts at the configuration
 * module and every script under `src`, reads each module's specifiers, and follows relative
 * ones, `compilerOptions.paths` aliases of the `tsconfig` chain and `package.json#imports`
 * entries to files on disk. Bare package names are covered by the lockfile and the build
 * identity, so they are not followed; the packages a module imports a service from are added by
 * `check-imported-packages.ts`. The scan also reports whether the configuration's import
 * closure names `Bun.env` or `import.meta.env`, which no recording view sees.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { Array, Option, pipe } from "effect";
import { importAliases, type ImportAlias } from "./check-import-aliases.js";
import { importedPackageFiles } from "./check-imported-packages.js";

/** Extensions tried, in order, for an import written without one. */
const IMPORT_SUFFIXES = [
  "",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".mjs",
  "/index.ts",
  "/index.tsx",
  "/index.mts",
  "/index.js",
];

/** The TypeScript sources a JavaScript specifier names, as TypeScript maps them. */
const SOURCE_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".tsx"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
};

/** Files whose text is read for further imports. */
const SCRIPT = /\.(?:[cm]?[jt]sx?)$/u;

/** Module specifiers: static and dynamic imports, re-exports and `require`. */
const SPECIFIER = /(?:from\s*|import\s*\(\s*|import\s+|require\s*\(\s*)["']([^"'\n]+)["']/gu;

/** Triple-slash references to files, which the compiler reads as it reads imports. */
const REFERENCE = /^\s*\/\/\/\s*<reference\s+path\s*=\s*["']([^"'\n]+)["']/gmu;

/** Environment access no `process.env` view sees. */
const UNSEEN_ENVIRONMENT = /\bBun\.env\b|\bimport\.meta\.env\b/u;

/** What the walk found. */
export interface ImportScan {
  /** Absolute paths outside `src` that the modules import, the configuration module included, and
   * the files of each package a service is imported from. */
  readonly outside: readonly string[];
  /** Whether the configuration's import closure reads the environment through `Bun.env` or `import.meta.env`. */
  readonly wholeEnvironment: boolean;
}

/**
 * Walks the imports of the configuration module and of the scripts under `src`.
 * @param request - Absolute project root, configuration module and `src` files (root-relative).
 * @returns Files outside `src` that are imported, and the environment flag.
 */
export function scanImports(request: {
  readonly projectRoot: string;
  readonly config: string;
  readonly sources: readonly string[];
}): ImportScan {
  const { projectRoot } = request;
  const { closure, text } = importWalker(projectRoot);
  const fromConfig = closure([request.config]);
  const scripts = request.sources.filter((file) => SCRIPT.test(file));
  const all = closure([request.config, ...scripts.map((file) => join(projectRoot, file))]);
  const source = `${join(projectRoot, "src")}${sep}`;
  return {
    outside: [
      ...[...all].filter((file) => !file.startsWith(source)),
      ...importedPackageFiles(all, text),
    ],
    wholeEnvironment: [...fromConfig].some((file) => UNSEEN_ENVIRONMENT.test(text(file))),
  };
}

/**
 * Finds the modules among `candidates` a seeded check worker must evaluate again when `changed`
 * files changed (task 4.2 of `fast-start-and-build`): those whose import closure holds a changed
 * file, by the same walk as the cache key, and every candidate those import. A module evaluated
 * again refers to the objects of the modules it imports, so they are evaluated in the same pass.
 * @param request - Absolute project root, candidate modules and changed files (absolute).
 * @returns Candidates to evaluate again.
 */
export function dependentModules(request: {
  readonly projectRoot: string;
  readonly candidates: readonly string[];
  readonly changed: ReadonlySet<string>;
}): readonly string[] {
  if (request.changed.size === 0) return [];
  const { closure } = importWalker(request.projectRoot);
  const reached = new Set<string>();
  for (const file of request.candidates) {
    const imports = closure([file]);
    if ([...imports].some((target) => request.changed.has(target)))
      for (const target of imports) reached.add(target);
  }
  return request.candidates.filter((file) => reached.has(file));
}

/**
 * Lists every file a set of modules reaches through relative, alias and `#imports` specifiers
 * and `/// <reference path>` lines, transitively, outside `node_modules`.
 * @param projectRoot - Absolute project root, whose `tsconfig` aliases apply.
 * @param starts - Absolute paths of the modules to start from.
 * @returns The modules and every file they reach, as absolute paths.
 */
export function importClosure(projectRoot: string, starts: readonly string[]): ReadonlySet<string> {
  return importWalker(projectRoot).closure(starts);
}

/**
 * Builds the import walk of one project: a reader that keeps each file's text and the closure
 * of a set of modules over relative, `paths` and `package.json#imports` specifiers.
 * @param projectRoot - Absolute project root.
 * @returns The closure and the text reader.
 */
function importWalker(projectRoot: string) {
  const aliases = importAliases(projectRoot);
  const texts = new Map<string, string>();
  const text = (file: string) => {
    const known = texts.get(file);
    if (known !== undefined) return known;
    const read = SCRIPT.test(file) ? readFileSync(file, "utf8") : "";
    texts.set(file, read);
    return read;
  };
  const closure = (starts: readonly string[]) => {
    const seen = new Set<string>();
    const pending = [...starts];
    for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
      if (seen.has(file) || !isFile(file)) continue;
      seen.add(file);
      for (const match of text(file).matchAll(SPECIFIER))
        for (const target of Option.toArray(resolveSpecifier(file, match[1] ?? "", aliases)))
          if (!target.split(sep).includes("node_modules")) pending.push(target);
      for (const match of text(file).matchAll(REFERENCE))
        pending.push(resolve(dirname(file), match[1] ?? ""));
    }
    return seen;
  };
  return { closure, text };
}

/**
 * Resolves one specifier of a module to a file.
 * @param importer - Absolute path of the importing module.
 * @param specifier - The specifier as written.
 * @param aliases - Path aliases of the project.
 * @returns The file, or none for a package name or a target that does not exist.
 */
function resolveSpecifier(
  importer: string,
  specifier: string,
  aliases: readonly ImportAlias[],
): Option.Option<string> {
  if (specifier.startsWith("./") || specifier.startsWith("../"))
    return resolveFile(resolve(dirname(importer), specifier));
  return pipe(
    aliases,
    Array.flatMap((alias) => aliasTargets(alias, specifier)),
    Array.findFirst((target) => Option.isSome(resolveFile(target))),
    Option.flatMap(resolveFile),
  );
}

/**
 * Substitutes a specifier into an alias's targets.
 * @param alias - Pattern with at most one `*` and its absolute targets.
 * @param specifier - The specifier as written.
 * @returns Absolute candidate paths, or none when the pattern does not match.
 */
function aliasTargets(alias: ImportAlias, specifier: string): readonly string[] {
  const [prefix = "", suffix] = alias.pattern.split("*");
  if (suffix === undefined) return specifier === prefix ? alias.targets : [];
  if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) return [];
  const middle = specifier.slice(prefix.length, specifier.length - suffix.length);
  return alias.targets.map((target) => target.replaceAll("*", middle));
}

/**
 * Resolves a path to a file the way a bundler would for TypeScript sources.
 * @param base - Absolute path a specifier names.
 * @returns The first candidate that is a file; a directory resolves through its index.
 */
function resolveFile(base: string): Option.Option<string> {
  const extension = /\.[cm]?jsx?$/u.exec(base)?.[0] ?? "";
  const stem = base.slice(0, base.length - extension.length);
  const sources = (SOURCE_EXTENSIONS[extension] ?? []).map((source) => `${stem}${source}`);
  const candidates = [...IMPORT_SUFFIXES.map((suffix) => `${base}${suffix}`), ...sources];

  return Array.findFirst(candidates, isFile);
}

/**
 * Tells whether a path is a file.
 * @param path - Absolute path.
 * @returns True for an existing file, false for a directory or nothing.
 */
function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}
