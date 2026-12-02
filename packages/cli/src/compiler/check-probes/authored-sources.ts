/**
 * Finds the authored files the project's compiler will read, by following imports from its
 * configuration with module resolution alone: no declaration file is parsed and no type program
 * is built.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import ts from "../../typescript-parser.js";

/** One authored file and what its module specifiers resolve to. */
export interface AuthoredSource {
  readonly source: ts.SourceFile;
  /** Resolved absolute file by specifier; unresolved specifiers are absent. */
  readonly imports: ReadonlyMap<string, string>;
}

/** Authored files of a project. */
export interface AuthoredSources {
  readonly files: ReadonlyMap<string, AuthoredSource>;
  /** True when a value of an event-only function type can exist in the project. */
  readonly eventFunctions: boolean;
}

/**
 * Reads the authored files reachable from a configuration.
 * @param roots - Files the configuration lists.
 * @param options - Its compiler options.
 * @returns Files in discovery order; declarations and packages in `node_modules` are left out.
 */
export function readAuthoredSources(
  roots: readonly string[],
  options: ts.CompilerOptions,
): AuthoredSources {
  const cache = ts.createModuleResolutionCache(process.cwd(), (name) => name, options);
  const files = new Map<string, AuthoredSource>();
  const packages = new Map<string, boolean>();
  let eventFunctions = false;
  const queue = roots.map((file) => resolve(file));
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    const name = file.replaceAll("\\", "/");
    if (files.has(name) || !isAuthored(name)) continue;
    const text = ts.sys.readFile(name);
    if (text === undefined) continue;
    if (/EventFunction|event-only/u.test(text)) eventFunctions = true;
    const target = options.target ?? ts.ScriptTarget.ESNext;
    const format = ts.getImpliedNodeFormatForFile(name, cache, ts.sys, options);
    const source = ts.createSourceFile(
      name,
      text,
      {
        languageVersion: target,
        ...(format === undefined ? {} : { impliedNodeFormat: format }),
      },
      true,
    );
    const imports = new Map<string, string>();
    files.set(name, { source, imports });
    const info = ts.preProcessFile(text, true, true);
    for (const reference of info.referencedFiles)
      queue.push(resolve(dirname(name), reference.fileName));
    for (const { fileName: specifier } of info.importedFiles) {
      if (imports.has(specifier)) continue;
      const resolved = ts.resolveModuleName(
        specifier,
        name,
        options,
        ts.sys,
        cache,
        undefined,
        format,
      ).resolvedModule?.resolvedFileName;
      if (resolved === undefined) continue;
      imports.set(specifier, resolved);
      if (isAuthored(resolved)) queue.push(resolved);
      else if (!eventFunctions) eventFunctions = dependsOnRelkit(resolved, packages);
    }
  }
  return { files, eventFunctions };
}

/** True for files whose statements the source rules read. */
function isAuthored(file: string): boolean {
  return (
    !file.includes("/node_modules/") &&
    !/\.d\.([cm]?ts|[^/]+\.ts)$/u.test(file) &&
    /\.[cm]?[jt]sx?$/u.test(file)
  );
}

/**
 * Tells whether a package other than RelKit's own could export an event function.
 * @param file - Resolved declaration file of the package.
 * @param packages - Answers by directory.
 * @returns True when its manifest depends on RelKit.
 */
function dependsOnRelkit(file: string, packages: Map<string, boolean>): boolean {
  const directory = dirname(file);
  const known = packages.get(directory);
  if (known !== undefined) return known;
  const depends =
    dirname(directory) === directory
      ? false
      : (manifestDepends(directory) ?? dependsOnRelkit(directory, packages));
  packages.set(directory, depends);
  return depends;
}

function manifestDepends(directory: string): boolean | undefined {
  try {
    const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8")) as Readonly<
      Record<string, unknown>
    >;
    // A manifest without a name only sets the module format of a build directory.
    if (typeof manifest.name !== "string") return undefined;
    if (isRelkit(manifest.name)) return false;
    return ["dependencies", "peerDependencies", "optionalDependencies"].some((field) =>
      Object.keys((manifest[field] as object | undefined) ?? {}).some(isRelkit),
    );
  } catch {
    return undefined;
  }
}

const isRelkit = (name: string) => name === "relkit" || name.startsWith("@relkit/");
