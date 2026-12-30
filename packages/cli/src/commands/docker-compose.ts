/**
 * The development services part of `relkit docker`. It reads the stores of `relkit.config.ts`
 * from its source, without running it, writes `compose.yaml` once, and adds the values of its
 * services to `.env.local`. A `compose.yaml` that differs is the developer's: it is left as it is,
 * and the services and variables it lacks are reported instead of written. Nothing is started.
 */
import { join } from "node:path";
import { Effect, Option } from "effect";
import { AddScaffoldError } from "create-relkit/add-types";
import { causeOf } from "relkit/diagnostics/failure";
import { readAppDiscovery } from "../scaffolding/project-discovery-app.js";
import type { CliFailureError } from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import { readProjectFile, type projectFileWriter } from "./docker-project-files.js";
import {
  composeServices,
  composeSource,
  envLocalSource,
  missingServices,
  type ComposeStores,
} from "./docker-compose-files.js";
import type { DockerComposeResult, DockerFileReport } from "./docker.types.js";

const CONFIG = "relkit.config.ts";
const UNREADABLE = "RELKIT_DOCKER_CONFIG_UNREADABLE";

/**
 * Writes `compose.yaml` and the `.env.local` values for the project's stores.
 * @param projectRoot - Absolute project root.
 * @param write - Writes one file of the project.
 * @returns The status of both files, and what a differing `compose.yaml` lacks; requires
 *   CliFileSystem. An application without such a store gets neither file.
 */
export const writeDevelopmentServices = Effect.fn("Cli.docker.compose")(function* (
  projectRoot: string,
  write: ReturnType<typeof projectFileWriter>,
) {
  const read = (path: string) => readProjectFile(projectRoot, path);
  const config = yield* read(CONFIG);
  if (Option.isNone(config)) return { files: [] } satisfies DockerComposeResult;
  const stores = yield* Effect.try({
    try: () => declaredStores(config.value, projectRoot),
    catch: unreadableConfig,
  });
  const services = composeServices(stores);
  if (services.length === 0) return { files: [] } satisfies DockerComposeResult;
  const report: DockerFileReport[] = [];
  const composeText = composeSource(services);
  const compose = yield* read("compose.yaml");
  const kept = Option.isSome(compose) && compose.value !== composeText;
  const lacking = kept ? missingServices(compose.value, services) : [];
  if (Option.isNone(compose)) yield* write("compose.yaml", composeText);
  report.push({
    path: "compose.yaml",
    status: Option.isNone(compose) ? "created" : kept ? "kept" : "unchanged",
  });
  // A kept file publishes the developer's own ports, so `.env.local` is theirs too: the values of
  // the services it lacks are printed, not written.
  if (!kept) {
    const before = Option.getOrUndefined(yield* read(".env.local"));
    const next = envLocalSource(
      before,
      services.flatMap((service) => service.variables),
    );
    if (next.text !== before) yield* write(".env.local", next.text);
    report.push({
      path: ".env.local",
      status: before === undefined ? "created" : next.added.length > 0 ? "updated" : "unchanged",
    });
  }
  return {
    files: report,
    ...(lacking.length > 0
      ? {
          missing: {
            services: lacking.map((service) => service.block).join(""),
            variables: lacking.flatMap((service) =>
              service.variables.map(([name, value]) => `${name}=${value}`),
            ),
          },
        }
      : {}),
  } satisfies DockerComposeResult;
});

function unreadableConfig(error: unknown): CliFailureError {
  return failWith({
    code: UNREADABLE,
    message: `${CONFIG} has no \`defineApp\` call RelKit can read, so its stores are not known.`,
    where: { file: CONFIG },
    // The reader is shared with `relkit add`: its own words are about an edit nobody asked for.
    causes: error instanceof AddScaffoldError ? [] : [causeOf(error, UNREADABLE)],
  });
}

/**
 * Reads which stores the application declares from the config source.
 * @param source - Text of `relkit.config.ts`.
 * @param projectRoot - Absolute project root.
 * @returns A Postgres or MySQL `database`, a Redis `cache` and the `s3()` keys of `storage`, the entry
 *   `default` first. Throws when the file has no readable `defineApp` call.
 */
function declaredStores(source: string, projectRoot: string): ComposeStores {
  const { profiles } = readAppDiscovery(source, join(projectRoot, "relkit.config.ts"), projectRoot);
  const buckets = profiles
    .filter((profile) => profile.capability === "bucket" && profile.adapter === "s3")
    .map((profile) => profile.name);
  return {
    postgres: profiles.some(
      (profile) => profile.capability === "database" && profile.adapter === "postgres",
    ),
    mysql: profiles.some(
      (profile) => profile.capability === "database" && profile.adapter === "mysql",
    ),
    mongo: profiles.some(
      (profile) => profile.capability === "database" && profile.adapter === "mongo",
    ),
    redis: profiles.some(
      (profile) => profile.capability === "cache" && profile.adapter === "redis",
    ),
    buckets: buckets.includes("default")
      ? ["default", ...buckets.filter((name) => name !== "default")]
      : buckets,
  };
}
