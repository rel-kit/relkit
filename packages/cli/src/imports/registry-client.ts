/**
 * Reads a package version's metadata and contracts from the project's registry (design D28 to D30,
 * Labs), without installing it: the packument (`@scope%2fname`), the version's entry, its tarball
 * and `dist/contract.json` inside it. It writes nothing. An unreachable registry, or a package or
 * version it does not have, fails with a coded error that carries the registry's answer.
 */
import { Duration, Effect, Option, Redacted } from "effect";
import { redactText } from "relkit/diagnostics/failure";
import type { ExportContract } from "relkit/services";
import { cliTry, type CliFailureError } from "../cli-errors.js";
import { fail, failWith, recordOf } from "../cli-failure.js";
import { CliHttp } from "../services/http.service.js";
import { registryConfigEffect, registryHeaders, type RegistryConfig } from "./registry-config.js";
import { boundedBytesEffect, RegistryLimits } from "./registry-limits.js";
import { tarballFileText } from "./registry-tar.js";

/**
 * The registry could not be reached, or answered with an error.
 * @experimental
 */
export const REGISTRY_UNREACHABLE = "RELKIT_SERVICE_REGISTRY_UNREACHABLE";
/**
 * The registry refused the login, or asks for one.
 * @experimental
 */
export const REGISTRY_DENIED = "RELKIT_SERVICE_REGISTRY_DENIED";
/**
 * The registry has no such package or version.
 * @experimental
 */
export const REGISTRY_NOT_FOUND = "RELKIT_SERVICE_REGISTRY_NOT_FOUND";
/**
 * The version has no readable `dist/contract.json`.
 * @experimental
 */
export const REGISTRY_CONTRACT = "RELKIT_SERVICE_REGISTRY_CONTRACT";

const MAX_PACKUMENT_BYTES = 64 * 1024 * 1024;
const MAX_ANSWER_CHARACTERS = 300;

/**
 * A version's entry in the packument.
 * @experimental
 */
export interface RegistryVersion {
  /** The registry it was read from. */
  readonly config: RegistryConfig;
  /** The version. */
  readonly version: string;
  /** Its `dist` field: `tarball`, and `attestations` when it was published with provenance. */
  readonly dist: { readonly tarball?: string; readonly attestations?: unknown };
}

/**
 * The URL of a package's packument.
 * @param registry - The registry, ending in `/`.
 * @param packageName - The package; a scope's slash is encoded, as `@scope%2fname`.
 * @returns The packument's URL.
 * @experimental
 */
export function packumentUrl(registry: string, packageName: string): string {
  return `${registry}${packageName.replaceAll("/", "%2f")}`;
}

/**
 * Reads a version's entry from the project's registry.
 * @param projectRoot - The project root, whose `.npmrc` names the registry.
 * @param packageName - The package.
 * @param version - The exact version.
 * @returns The entry. Fails with `RELKIT_SERVICE_REGISTRY_UNREACHABLE` or
 *   `RELKIT_SERVICE_REGISTRY_NOT_FOUND`, whose message carries the registry's answer.
 * @experimental
 */
export const registryVersionEffect = Effect.fn("Imports.registryVersion")(function* (
  projectRoot: string,
  packageName: string,
  version: string,
) {
  const http = yield* CliHttp;
  const config = yield* registryConfigEffect(projectRoot, packageName);
  const url = packumentUrl(config.registry, packageName);
  const text = yield* getEffect(config, url, packageName, (response) =>
    http.text(response, MAX_PACKUMENT_BYTES),
  );
  const packument = yield* cliTry("registry.packument", () => JSON.parse(text) as Packument).pipe(
    Effect.mapError((error) =>
      because(REGISTRY_UNREACHABLE, `${url} answered with something not JSON.`, error),
    ),
  );
  const entry = packument.versions?.[version];
  if (entry === undefined)
    return yield* Effect.fail(
      fail(
        REGISTRY_NOT_FOUND,
        `${config.registry} has no version ${version} of ${packageName}. It has: ${versionsOf(packument)}.`,
      ),
    );
  return Object.freeze<RegistryVersion>({ config, version, dist: entry.dist ?? {} });
});

/**
 * Reads the contracts of a version from its tarball, without installing it.
 * @param projectRoot - The project root.
 * @param packageName - The package.
 * @param version - The exact version.
 * @returns Each exported service's contract, by service name. Fails as `registryVersionEffect`
 *   does, or with `RELKIT_SERVICE_REGISTRY_CONTRACT` when the tarball has no readable contract.
 * @experimental
 */
export const registryContractsEffect = Effect.fn("Imports.registryContracts")(function* (
  projectRoot: string,
  packageName: string,
  version: string,
) {
  const entry = yield* registryVersionEffect(projectRoot, packageName, version);
  const name = `${packageName}@${version}`;
  const tarball = entry.dist.tarball;
  if (tarball === undefined)
    return yield* Effect.fail(fail(REGISTRY_CONTRACT, `${name} has no tarball in the registry.`));
  const { tarballBytes } = yield* RegistryLimits;
  const bytes = yield* getEffect(entry.config, tarball, name, (response) =>
    boundedBytesEffect(response, tarballBytes),
  );
  const maybeText = yield* cliTry("registry.tarball", () =>
    tarballFileText(bytes, "dist/contract.json"),
  ).pipe(
    Effect.mapError((error) =>
      because(REGISTRY_CONTRACT, `${tarball} is not a gzipped tarball.`, error),
    ),
  );
  if (Option.isNone(maybeText))
    return yield* Effect.fail(
      fail(
        REGISTRY_CONTRACT,
        `${name} has no dist/contract.json, so it exports no RelKit service.`,
      ),
    );
  return yield* cliTry(
    "registry.contract",
    () => JSON.parse(maybeText.value) as Readonly<Record<string, ExportContract>>,
  ).pipe(
    Effect.mapError((error) =>
      because(REGISTRY_CONTRACT, `dist/contract.json of ${name} is not valid JSON.`, error),
    ),
  );
});

/** The part of a packument read here. */
interface Packument {
  readonly versions?: Readonly<Record<string, Omit<RegistryVersion, "config" | "version">>>;
  readonly "dist-tags"?: Readonly<Record<string, string>>;
}

/**
 * Sends a GET and reads an OK answer within the request limit; anything else fails with the
 * registry's answer, and no answer in time fails with `RELKIT_SERVICE_REGISTRY_UNREACHABLE`.
 */
function getEffect<A>(
  config: RegistryConfig,
  url: string,
  what: string,
  read: (response: Response) => Effect.Effect<A, unknown, CliHttp>,
): Effect.Effect<A, CliFailureError, CliHttp> {
  return Effect.gen(function* () {
    const limits = yield* RegistryLimits;
    return yield* getOnceEffect(config, url, what, read).pipe(
      Effect.timeoutOrElse({
        duration: limits.request,
        orElse: () =>
          Effect.fail(
            fail(
              REGISTRY_UNREACHABLE,
              `${config.registry} did not answer for ${what} in ${Duration.format(limits.request)}.`,
            ),
          ),
      }),
    );
  });
}

/** What an answer other than 200 means; any other status is a registry that does not work. */
const ANSWER_CODES: ReadonlyMap<number, string> = new Map([
  [401, REGISTRY_DENIED],
  [403, REGISTRY_DENIED],
  [404, REGISTRY_NOT_FOUND],
]);

function because<Thrown>(code: string, message: string, thrown: Thrown): CliFailureError {
  return failWith({ code, message, causes: [recordOf(thrown, code)] });
}

/** A registry or a proxy may repeat the request it refuses. */
function tokenValues({ tokens }: RegistryConfig): readonly string[] {
  return tokens.map(({ token }) => Redacted.value(token));
}

/** One GET without its time limit. */
function getOnceEffect<A>(
  config: RegistryConfig,
  url: string,
  what: string,
  read: (response: Response) => Effect.Effect<A, unknown, CliHttp>,
): Effect.Effect<A, CliFailureError, CliHttp> {
  return Effect.scoped(
    Effect.gen(function* () {
      const http = yield* CliHttp;
      // fetch follows redirects and drops `authorization` on one to another origin, as the Fetch
      // standard says; service-registry-limits.test.ts checks it.
      const response = yield* http
        .request(url, { headers: registryHeaders(config, url) })
        .pipe(
          Effect.mapError((error) =>
            because(REGISTRY_UNREACHABLE, `Could not reach ${config.registry}.`, error),
          ),
        );
      if (!response.ok) {
        const body = yield* http.text(response, 64 * 1024).pipe(Effect.orElseSucceed(() => ""));
        const answer = redactText(body.trim(), tokenValues(config)).slice(0, MAX_ANSWER_CHARACTERS);
        const code = ANSWER_CODES.get(response.status) ?? REGISTRY_UNREACHABLE;
        const status = `${response.status} ${response.statusText}`.trim();
        return yield* Effect.fail(
          fail(
            code,
            `${config.registry} answered ${status} for ${what}${answer ? `: ${answer}` : "."}`,
          ),
        );
      }
      return yield* read(response).pipe(
        Effect.mapError((error) => because(REGISTRY_UNREACHABLE, `Could not read ${url}.`, error)),
      );
    }),
  );
}

/** The versions a packument lists, newest last, with its tags. */
function versionsOf(packument: Packument): string {
  const versions = Object.keys(packument.versions ?? {});
  const tags = Object.entries(packument["dist-tags"] ?? {}).map(
    ([tag, value]) => `${tag} ${value}`,
  );
  const listed = versions.length === 0 ? "no versions" : versions.join(", ");
  return tags.length === 0 ? listed : `${listed} (${tags.join(", ")})`;
}
