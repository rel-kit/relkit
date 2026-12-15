/** Captures project capabilities for scoped checks, warm development checks, and builds. */
import { Context, Effect, Layer } from "effect";
import { buildProjectEffect } from "../commands/build.js";
import { createDevChecker } from "../commands/dev-check.js";
import { cachedDevelopmentCheckEffect } from "../commands/dev-check-cached.js";
import { CliCompiler } from "./compiler.service.js";
import { CliFileSystem } from "./filesystem.service.js";
import { CliModules } from "./modules.service.js";
import { CliProcess } from "./process.service.js";
import { CliCleanup } from "./cleanup.service.js";
import { CliCache } from "../cache/cache.service.js";
import { buildCapabilitiesLayer } from "./project-capabilities.js";
import type { ProjectCapabilities } from "./project.types.js";
import { checkProjectEffect } from "../commands/check.js";
import { DependencySource, SelectedDependencies } from "relkit/provider/dependencies";

/** Project authoring domain; compilation/build resources belong to individual operation scopes. */
export class CliProject extends Context.Service<CliProject, ProjectCapabilities>()(
  "relkit/cli/Project",
) {}

/**
 * Captures explicit project adapters once, without executing compilation during acquisition.
 * @returns A domain Layer whose methods retain exact failures and own their operation scopes.
 * @remarks Development checks use an isolated compiler group. Each call joins
 * its process and descendants before returning or propagating interruption.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * const checked = await Effect.runPromise(Effect.gen(function* () {
 *   const project = yield* CliProject;
 *   return yield* project.check({ projectRoot: process.cwd() });
 * }).pipe(Effect.provide(projectLiveLayer)));
 * const development = await Effect.runPromise(CliProject.use((project) =>
 *   project.checkDevelopment({ projectRoot: process.cwd(), generationId: "initial" })
 * ).pipe(Effect.provide(projectLiveLayer)));
 * ```
 */
export const projectLayer = Layer.effect(
  CliProject,
  Effect.gen(function* () {
    const compiler = yield* CliCompiler;
    const files = yield* CliFileSystem;
    const modules = yield* CliModules;
    const processes = yield* CliProcess;
    const cleanup = yield* CliCleanup;
    const dependencies = yield* SelectedDependencies;
    const dependencySource = yield* DependencySource;
    const cache = yield* CliCache;
    // One warm checker per invocation: every development check of a session reuses it.
    const devChecker = yield* Effect.acquireRelease(
      Effect.sync(createDevChecker),
      (checker) => checker.close,
    );

    return CliProject.of({
      check: (options) =>
        checkProjectEffect(options).pipe(
          Effect.provideService(SelectedDependencies, dependencies),
          Effect.provideService(CliCompiler, compiler),
          Effect.provideService(CliFileSystem, files),
          Effect.provideService(CliModules, modules),
          Effect.provideService(CliCache, cache),
        ),
      checkDevelopment: (request) =>
        cachedDevelopmentCheckEffect(devChecker, request).pipe(
          Effect.provideService(CliCompiler, compiler),
          Effect.provideService(CliFileSystem, files),
          Effect.provideService(CliCache, cache),
        ),
      warmDevelopment: (projectRoot) => devChecker.warm(projectRoot),
      build: (options) =>
        buildProjectEffect(options).pipe(
          Effect.provideService(DependencySource, dependencySource),
          Effect.provideService(SelectedDependencies, dependencies),
          Effect.provideService(CliCompiler, compiler),
          Effect.provideService(CliFileSystem, files),
          Effect.provideService(CliModules, modules),
          Effect.provideService(CliCache, cache),
          Effect.provideService(CliProcess, processes),
          Effect.provideService(CliCleanup, cleanup),
        ),
    });
  }),
);

/** Invocation-owned live project graph; tests replace projectLayer's capability inputs. */
export const projectLiveLayer = projectLayer.pipe(Layer.provide(buildCapabilitiesLayer));
