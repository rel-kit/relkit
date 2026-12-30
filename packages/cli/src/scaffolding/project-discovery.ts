/** Composes source inspection and filesystem discovery into service, artifact and provider facts used by CLI scaffolding resolution. */

import { join, resolve } from "node:path";
import { Context, Effect, Layer } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { createFailure } from "relkit/diagnostics/failure";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { domainError, domainTry, errorMessage, hasErrno } from "create-relkit/generator-errors";
import { runGeneratorPromise } from "create-relkit/generator-runtime";
import { discoveryFacts } from "./project-discovery-facts.js";
import type { ProjectDiscoveryService } from "./project-discovery.service.types.js";
import type { ProjectDiscovery } from "./project-discovery-types.js";

/** Declaration-only project discovery authority; never imports user application modules. */
export class ProjectDiscoveryServiceTag extends Context.Service<
  ProjectDiscoveryServiceTag,
  ProjectDiscoveryService
>()("create-relkit/ProjectDiscovery") {}

/**
 * Discovery implementation with bounded independent reads and deterministic source order.
 * @returns A ProjectDiscovery Layer requiring only GeneratorFileSystem authority.
 */
export const projectDiscoveryLive = Layer.effect(
  ProjectDiscoveryServiceTag,
  Effect.gen(function* () {
    const fs = yield* GeneratorFileSystem;
    return ProjectDiscoveryServiceTag.of({
      discover: Effect.fn("ProjectDiscovery.discover")((projectRoot: string) =>
        observeExecution(
          "generator",
          "discovery.discover",
          Effect.gen(function* () {
            const root = resolve(projectRoot);
            const appSource = yield* Effect.gen(function* () {
              const manifest = yield* fs.readText(join(root, "package.json"));
              const config = yield* fs.readText(join(root, "relkit.config.ts"));
              yield* readableManifestEffect(manifest);

              return config;
            }).pipe(
              // A file that exists and cannot be read is a different mistake than a wrong folder.
              Effect.mapError((error) => (hasErrno(error, "ENOENT") ? notAProject(root) : error)),
            );
            const paths = yield* fs.glob(root, "src/**/*.ts");
            const modules = yield* Effect.forEach(
              paths,
              (path) =>
                fs
                  .readText(join(root, path))
                  .pipe(Effect.map((text) => ({ fileName: path, text }))),
              { concurrency: 4 },
            );
            return yield* domainTry(() => discoveryFacts(root, appSource, modules));
          }),
        ),
      ),
    });
  }),
);

/**
 * Discovers canonical RelKit source facts using caller-provided filesystem authority.
 * @param projectRoot - Project directory.
 * @returns Lazy declaration-only discovery with its service visible in the type.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { discoverProjectEffect, projectDiscoveryLive } from "@relkit/cli/scaffolding";
 * const inspect = discoverProjectEffect("./my-app").pipe(Effect.provide(projectDiscoveryLive));
 * // Supply GeneratorFileSystem at the application or test composition boundary.
 * ```
 */
export const discoverProjectEffect = Effect.fn("ProjectDiscovery.inspect")(
  function* (projectRoot: string) {
    return yield* (yield* ProjectDiscoveryServiceTag).discover(projectRoot);
  },
  (effect) => observeExecution("generator", "ProjectDiscovery.inspect", effect),
);

/**
 * Preserves the existing Promise discovery API and original rejection constructors.
 * @param projectRoot - Project directory.
 * @returns Canonical services, artifacts and profiles.
 */
export function discoverProject(projectRoot: string): Promise<ProjectDiscovery> {
  return runGeneratorPromise(
    discoverProjectEffect(projectRoot).pipe(Effect.provide(projectDiscoveryLive)),
  );
}

function notAProject(root: string) {
  return domainError(
    new AddScaffoldError(
      ADD_FAILURE_CODES.invalidProject,
      `${root} is not a RelKit project (package.json and relkit.config.ts are required).`,
    ),
  );
}

/** Stops on a broken manifest here, before a plan edits it. */
function readableManifestEffect(text: string) {
  return Effect.try({
    try: () => JSON.parse(text) as unknown,
    catch: (cause) => {
      const code = ADD_FAILURE_CODES.invalidProject;
      const message = `package.json is not valid JSON: ${errorMessage(cause)}.`;
      const where = { file: "package.json", owner: "project" } as const;

      return domainError(
        new AddScaffoldError(code, message, createFailure({ code, message, where })),
      );
    },
  });
}
