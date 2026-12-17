/**
 * Decides whether the type-check digest can cover what the compiler reads (design D10). The
 * digest hashes files under the project root only, so a `tsconfig` in effect that names a path
 * outside the root (`include`, `files`, `references`, `paths`, `rootDirs`, `typeRoots`,
 * `baseUrl`), or that itself lies outside the root, makes the verdict unskippable. A file of the
 * chain that does not parse counts as reaching outside: an unneeded type-check is the safe error.
 */
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { Option, Schema } from "effect";
import { readJson } from "./check-import-aliases.js";
import { tsconfigChain } from "./check-inputs.js";

const pathList = Schema.optionalKey(Schema.Array(Schema.String));

const tsconfigSchema = Schema.Struct({
  include: pathList,
  files: pathList,
  references: Schema.optionalKey(Schema.Array(Schema.Struct({ path: Schema.String }))),
  compilerOptions: Schema.optionalKey(
    Schema.Struct({
      baseUrl: Schema.optionalKey(Schema.String),
      paths: Schema.optionalKey(Schema.Record(Schema.String, Schema.Array(Schema.String))),
      rootDirs: pathList,
      typeRoots: pathList,
    }),
  ),
});

/**
 * Tells whether the project's type-check may read files outside its root through its
 * configuration.
 * @param projectRoot - Absolute project root.
 * @returns True when any `tsconfig` of the chain lies outside the root, does not parse, or names
 *   a path outside the root.
 */
export function typecheckReachesOutside(projectRoot: string): boolean {
  return tsconfigChain(join(projectRoot, "tsconfig.json")).some((file) => {
    if (outside(projectRoot, file)) return true;
    const maybeConfig = Option.flatMap(readJson(file), Schema.decodeUnknownOption(tsconfigSchema));
    if (Option.isNone(maybeConfig)) return true;
    return namedPaths(dirname(file), maybeConfig.value).some((path) => outside(projectRoot, path));
  });
}

/**
 * Lists every path one configuration names, resolved as TypeScript resolves it.
 * @param directory - Directory of the configuration file.
 * @param config - Its parsed content.
 * @returns Absolute paths, with glob segments cut off.
 */
function namedPaths(directory: string, config: typeof tsconfigSchema.Type): readonly string[] {
  const options = config.compilerOptions ?? {};
  const base = options.baseUrl === undefined ? directory : resolve(directory, options.baseUrl);
  const local = [
    ...(config.include ?? []),
    ...(config.files ?? []),
    ...(config.references ?? []).map((reference) => reference.path),
    ...(options.rootDirs ?? []),
    ...(options.typeRoots ?? []),
    ...(options.baseUrl === undefined ? [] : [options.baseUrl]),
  ];
  const aliased = Object.values(options.paths ?? {}).flat();
  return [
    ...local.map((path) => resolve(directory, beforeGlob(path))),
    ...aliased.map((path) => resolve(base, beforeGlob(path))),
  ];
}

/**
 * Cuts a pattern at its first wildcard segment, so `../shared/**\/*.ts` names `../shared`.
 * @param pattern - Path or glob pattern.
 * @returns The fixed leading part.
 */
function beforeGlob(pattern: string): string {
  const segments = pattern.split("/");
  const wild = segments.findIndex((segment) => /[*?[{]/u.test(segment));
  return wild === -1 ? pattern : segments.slice(0, wild).join("/");
}

/**
 * Tells whether a path lies outside the project root.
 * @param projectRoot - Absolute project root.
 * @param path - Absolute path.
 * @returns True when the path is not the root or below it.
 */
function outside(projectRoot: string, path: string): boolean {
  const local = relative(projectRoot, path);
  return local.startsWith("..") || isAbsolute(local);
}
