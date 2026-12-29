/**
 * The registry a project installs from (design D28 to D30, Labs), read as npm reads it. A key is
 * looked up in `npm_config_<key>`, then the project's `.npmrc`, then the user's `.npmrc`
 * (`npm_config_userconfig`, else `~/.npmrc`). A scoped package's `@scope:registry` wins over
 * `registry`; without either the registry is `https://registry.npmjs.org/`. An `_authToken` for the
 * registry's host and path in either `.npmrc` is sent as a bearer token. Reading writes nothing.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { Effect, Redacted } from "effect";
import { CliFileSystem } from "../services/filesystem.service.js";

/**
 * The registry npm uses when nothing names another.
 * @experimental
 */
export const DEFAULT_REGISTRY = "https://registry.npmjs.org/";

/**
 * One `_authToken` of an `.npmrc`, for the URLs under its prefix.
 * @experimental
 */
export interface RegistryToken {
  /** `//host/path/`, as the `.npmrc` key names it. */
  readonly prefix: string;
  /** The token. */
  readonly token: Redacted.Redacted<string>;
}

/**
 * The registry of a package, and the tokens it may need.
 * @experimental
 */
export interface RegistryConfig {
  /** The registry's URL, ending in `/`. */
  readonly registry: string;
  /** Where it was set: an environment variable, an `.npmrc` path, or `default`. */
  readonly source: string;
  /** The tokens of both `.npmrc` files; the project's win. */
  readonly tokens: readonly RegistryToken[];
}

/**
 * Reads the registry a package installs from.
 * @param projectRoot - The project root, whose `.npmrc` is read.
 * @param packageName - The package, such as `@acme/moyasar`; its scope may name its own registry.
 * @returns The registry, where it was set, and the tokens. Missing files are skipped;
 *   one that cannot be read fails, because it may name the registry or its token.
 * @experimental
 */
export const registryConfigEffect = Effect.fn("Imports.registryConfig")(function* (
  projectRoot: string,
  packageName: string,
) {
  const env = yield* Effect.sync(() => ({ ...process.env }));
  const projectFile = join(projectRoot, ".npmrc");
  const userFile =
    env["npm_config_userconfig"] ?? env["NPM_CONFIG_USERCONFIG"] ?? join(homedir(), ".npmrc");
  const project = yield* npmrcEffect(projectFile, env);
  const user = yield* npmrcEffect(userFile, env);
  const scope = packageName.startsWith("@") ? packageName.split("/")[0] : undefined;
  const keys = scope === undefined ? ["registry"] : [`${scope}:registry`, "registry"];
  for (const key of keys) {
    const sources: readonly (readonly [string | undefined, string])[] = [
      [env[`npm_config_${key}`] ?? env[`NPM_CONFIG_${key.toUpperCase()}`], `npm_config_${key}`],
      [project[key], projectFile],
      [user[key], userFile],
    ];
    const found = sources.find(([value]) => value !== undefined && value !== "");
    if (found !== undefined) return config(found[0]!, found[1], tokensOf({ ...user, ...project }));
  }
  return config(DEFAULT_REGISTRY, "default", tokensOf({ ...user, ...project }));
});

/**
 * The `Authorization` header for a URL, when an `.npmrc` has a token for it.
 * @param settings - The registry settings.
 * @param url - The packument or tarball URL.
 * @returns The headers to send: the token of the longest matching prefix, else none.
 * @experimental
 */
export function registryHeaders(settings: RegistryConfig, url: string): Headers {
  const headers = new Headers({ accept: "application/json" });
  const parsed = new URL(url);
  const key = `//${parsed.host}${parsed.pathname}`;
  const match = settings.tokens
    .filter((entry) => key.startsWith(entry.prefix))
    .sort((left, right) => right.prefix.length - left.prefix.length)[0];
  if (match !== undefined) headers.set("authorization", `Bearer ${Redacted.value(match.token)}`);
  return headers;
}

/**
 * Parses an `.npmrc`: `key=value` lines, `#` and `;` comments, quotes and `${VAR}` expanded.
 * @param text - The file's text.
 * @param env - The variables `${VAR}` reads.
 * @returns Each key's value; a later line wins.
 * @experimental
 */
export function parseNpmrc(
  text: string,
  env: Readonly<Record<string, string | undefined>>,
): Readonly<Record<string, string>> {
  const values: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/u)) {
    const line = raw.trim();
    const at = line.indexOf("=");
    if (line.startsWith("#") || line.startsWith(";") || at <= 0) continue;
    const quoted = line.slice(at + 1).trim();
    const value = /^(["']).*\1$/u.test(quoted) ? quoted.slice(1, -1) : quoted;
    values[line.slice(0, at).trim()] = value.replace(
      /\$\{([^}]+)\}/gu,
      (_, name: string) => env[name] ?? "",
    );
  }
  return values;
}

/** Reads one `.npmrc`; a missing file has no keys, and one that cannot be read fails. */
const npmrcEffect = Effect.fn("Imports.npmrc")(function* (
  file: string,
  env: Readonly<Record<string, string | undefined>>,
) {
  const files = yield* CliFileSystem;
  if (!(yield* files.exists(file))) return {};

  return parseNpmrc(yield* files.readText(file), env);
});

/** The settings, with the registry ending in `/`. */
function config(registry: string, source: string, tokens: readonly RegistryToken[]) {
  const url = registry.endsWith("/") ? registry : `${registry}/`;
  return Object.freeze<RegistryConfig>({ registry: url, source, tokens });
}

/** The `//host/path/:_authToken` entries of `.npmrc` keys. */
function tokensOf(values: Readonly<Record<string, string>>): readonly RegistryToken[] {
  return Object.entries(values).flatMap(([key, value]) => {
    if (!key.startsWith("//") || !key.endsWith(":_authToken") || value === "") return [];
    const prefix = key.slice(0, -":_authToken".length);
    return [{ prefix: prefix.endsWith("/") ? prefix : `${prefix}/`, token: Redacted.make(value) }];
  });
}
