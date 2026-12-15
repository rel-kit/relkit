/**
 * The path aliases a project's modules may import through: `compilerOptions.paths` of the
 * `tsconfig.json` chain (relative to `baseUrl`, or to the file that declares them) and the
 * `imports` field of `package.json`. A file that does not parse contributes no alias; the
 * `tsconfig` and `package.json` files themselves are inputs, so editing one is still a change.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Array, Option, Record, Schema } from "effect";

/** One alias: a pattern with at most one `*`, and absolute targets with the same. */
export interface ImportAlias {
  readonly pattern: string;
  readonly targets: readonly string[];
}

const tsconfigSchema = Schema.Struct({
  extends: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
  compilerOptions: Schema.optionalKey(
    Schema.Struct({
      baseUrl: Schema.optionalKey(Schema.String),
      paths: Schema.optionalKey(Schema.Record(Schema.String, Schema.Array(Schema.String))),
    }),
  ),
});
type Tsconfig = typeof tsconfigSchema.Type;

const manifestSchema = Schema.Struct({
  imports: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});

/**
 * Collects the aliases of a project.
 * @param projectRoot - Absolute project root.
 * @returns `paths` aliases first, then `package.json#imports` entries.
 */
export function importAliases(projectRoot: string): readonly ImportAlias[] {
  return [...pathAliases(join(projectRoot, "tsconfig.json")), ...packageImports(projectRoot)];
}

/**
 * Reads `paths` from the nearest file of the `extends` chain that declares it, resolved against
 * the nearest `baseUrl` of the chain, which TypeScript inherits, or else the file declaring
 * `paths`.
 * @param file - Absolute `tsconfig` path.
 * @returns Aliases with absolute targets.
 */
function pathAliases(file: string): readonly ImportAlias[] {
  const chain = configChain(file);
  const maybePaths = Array.findFirst(chain, ({ path, config }) =>
    Option.map(Option.fromUndefinedOr(config.compilerOptions?.paths), (paths) => ({
      paths,
      base: dirname(path),
    })),
  );
  if (Option.isNone(maybePaths)) return [];

  const { paths, base: declaringDirectory } = maybePaths.value;
  const maybeBaseUrl = Array.findFirst(chain, ({ path, config }) =>
    Option.map(Option.fromUndefinedOr(config.compilerOptions?.baseUrl), (baseUrl) =>
      resolve(dirname(path), baseUrl),
    ),
  );
  const base = Option.getOrElse(maybeBaseUrl, () => declaringDirectory);

  return Object.entries(paths).map(([pattern, targets]) => ({
    pattern,
    targets: targets.map((target) => resolve(base, target)),
  }));
}

/**
 * Reads a `tsconfig` and the relative files it extends, nearest first, until one is missing or
 * does not parse, or the chain loops.
 * @param file - Absolute `tsconfig` path.
 * @returns Each file of the chain with its parsed content.
 */
function configChain(
  file: string,
): readonly { readonly path: string; readonly config: Tsconfig }[] {
  const chain: { readonly path: string; readonly config: Tsconfig }[] = [];
  const seen = new Set<string>();
  for (let next = Option.some(file); Option.isSome(next) && !seen.has(next.value);) {
    const path = next.value;
    seen.add(path);
    const maybeConfig = Option.flatMap(readJson(path), Schema.decodeUnknownOption(tsconfigSchema));
    if (Option.isNone(maybeConfig)) break;
    chain.push({ path, config: maybeConfig.value });
    next = parentConfig(path, maybeConfig.value);
  }
  return chain;
}

/**
 * Finds the relative file a `tsconfig` extends; the first one when it lists several.
 * @param path - Absolute `tsconfig` path.
 * @param config - Its parsed content.
 * @returns The parent's absolute path, or none.
 */
function parentConfig(path: string, config: Tsconfig): Option.Option<string> {
  const entries = typeof config.extends === "string" ? [config.extends] : (config.extends ?? []);
  const relative = entries.filter((entry) => entry.startsWith("."));
  return Option.map(Option.fromUndefinedOr(relative.at(-1)), (entry) => {
    const target = resolve(dirname(path), entry);
    return target.endsWith(".json") ? target : `${target}.json`;
  });
}

/**
 * Reads `package.json#imports`, taking every string a condition object leads to.
 * @param projectRoot - Absolute project root.
 * @returns Aliases with absolute targets.
 */
function packageImports(projectRoot: string): readonly ImportAlias[] {
  const maybeManifest = Option.flatMap(
    readJson(join(projectRoot, "package.json")),
    Schema.decodeUnknownOption(manifestSchema),
  );
  if (Option.isNone(maybeManifest)) return [];
  const imports = maybeManifest.value.imports ?? {};
  return Object.entries(imports).map(([pattern, value]) => ({
    pattern,
    targets: strings(value)
      .filter((target) => target.startsWith("."))
      .map((target) => resolve(projectRoot, target)),
  }));
}

/**
 * Collects the strings of a nested conditions value.
 * @param value - A string, an array or a conditions object.
 * @returns Every string in it, in order.
 */
function strings(value: unknown): readonly string[] {
  if (typeof value === "string") return [value];
  if (globalThis.Array.isArray(value)) return value.flatMap(strings);
  if (typeof value === "object" && value !== null)
    return Record.values(value as Readonly<Record<string, unknown>>).flatMap(strings);
  return [];
}

/**
 * Reads a JSON file that may hold comments and trailing commas.
 * @param path - Absolute path.
 * @returns The parsed value, or none when the file is absent or does not parse.
 */
export function readJson(path: string): Option.Option<unknown> {
  if (!existsSync(path)) return Option.none();
  return parseJson(withoutComments(readFileSync(path, "utf8")));
}

/** Parses JSON text, or none. */
const parseJson = Option.liftThrowable((text: string): unknown => JSON.parse(text));

/**
 * Removes comments and trailing commas outside strings.
 * @param text - JSON with comments.
 * @returns Plain JSON text.
 */
function withoutComments(text: string): string {
  const stripped = text.replace(
    /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//gu,
    (_match, string: string | undefined) => string ?? "",
  );
  return stripped.replace(/,(\s*[}\]])/gu, "$1");
}
