import { join, resolve } from "node:path";
import { Effect, Option, Ref } from "effect";
import { createDiagnostic } from "relkit/diagnostics";
import { cliOriginalError, cliPromise } from "../cli-errors.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import { buildCapabilitiesLayer } from "../services/project-capabilities.js";
import { checkProjectEffect } from "./check.js";
import { buildFailure } from "./build-result.js";
import { publishBuildEffect } from "./build-publish.js";
import { upToDateBuildEffect } from "../cache/build-record.js";
import type { BuildRecord, BuildRecordTarget } from "../cache/build-record.types.js";
import type { DeferredTypecheck } from "./check-deferred.types.js";
import { defaultBuildRuntime } from "../runtime/index.js";
import { errorMessage } from "./build-support.js";
import { libraryBuildOf } from "../library/library-build-of.js";
import type { BuildOptions, BuildResult } from "./build.types.js";
export type { BuildOptions, BuildResult } from "./build.types.js";

/**
 * Builds one cohort using scoped staging, concurrent native readers, and atomic publication.
 * With the cache, a build whose inputs, type-check digest and output files all match the last
 * recorded build stops at once (design D11); otherwise the check runs through the cache and its
 * type-check runs beside the bundler.
 * @param options - Build roots, compiler inputs, and an optional foreign check adapter.
 * @returns A lazy build result; interruption and defects remain visible and never activate a partial stage.
 */
export const buildProjectEffect = Effect.fn("Project.build")(
  function* (options: BuildOptions = {}) {
    const projectRoot = resolve(options.projectRoot ?? process.cwd());
    const buildDirectory = resolve(options.buildDirectory ?? join(projectRoot, ".relkit", "build"));
    const maybeRecord = recordTarget(projectRoot, buildDirectory, options);
    if (options.cache === "reuse" && Option.isSome(maybeRecord)) {
      const maybeUpToDate = yield* observeCli(
        "build.upToDate",
        upToDateBuildEffect(maybeRecord.value),
      ).pipe(Effect.orElseSucceed(() => Option.none<BuildRecord["result"]>()));
      if (Option.isSome(maybeUpToDate))
        return upToDateResult(projectRoot, buildDirectory, maybeUpToDate.value);
    }
    const { checked, typecheck } =
      options.check === undefined
        ? yield* productionCheck({ ...options, buildDirectory })
        : {
            checked: yield* cliPromise("build.checkOverride", (signal) =>
              options.check!({ ...options, mode: "production", signal }),
            ),
            typecheck: Option.none<DeferredTypecheck>(),
          };
    const graphHash = checked.graphHash;
    if (!checked.ok || graphHash === undefined)
      return buildFailure(projectRoot, buildDirectory, checked.diagnostics);
    const library = yield* libraryBuildOf({ projectRoot, checked, typecheck });
    if (Option.isSome(library)) return library.value;
    const publication = {
      projectRoot,
      buildDirectory,
      checked: { ...checked, graphHash, diagnostics: [...checked.diagnostics] },
      options,
      typecheck,
      record: maybeRecord,
    };
    return yield* publishBuildEffect(publication).pipe(
      Effect.catchTag("CliAdapterError", (error) =>
        Effect.succeed(
          buildFailure(projectRoot, buildDirectory, [
            ...checked.diagnostics,
            createDiagnostic({
              code: "RELKIT_BUILD_FAILED",
              severity: "error",
              message: errorMessage(cliOriginalError(error)),
            }),
          ]),
        ),
      ),
    );
  },
  (effect, _options: BuildOptions = {}) => observeCli("project.build", effect),
);

/**
 * Runs the build's production check through the cache, with its type-check deferred so the
 * build runs it beside the bundler.
 * @param options - Build options, with the absolute output directory.
 * @returns The check and the type-check it handed over; none when type-checking is off.
 */
const productionCheck = Effect.fn("Project.buildCheck")(function* (
  options: BuildOptions & { readonly buildDirectory: string },
) {
  const handed = yield* Ref.make(Option.none<DeferredTypecheck>());
  const checked = yield* checkProjectEffect({
    ...options,
    mode: "production",
    ...(options.typecheck === false ? {} : { typecheck: "deferred" as const }),
    onDeferredTypecheck: (deferred) => Ref.set(handed, Option.some(deferred)),
  });
  return { checked, typecheck: yield* Ref.get(handed) };
});

/**
 * Says where a build is recorded, when it can be: its check uses the cache, is not replaced or
 * given a configuration value, and type-checks.
 * @param projectRoot - Absolute project root.
 * @param buildDirectory - Absolute output directory.
 * @param options - Build options.
 * @returns The record's target, or none.
 */
function recordTarget(
  projectRoot: string,
  buildDirectory: string,
  options: BuildOptions,
): Option.Option<BuildRecordTarget> {
  const cached = options.cache === "reuse" || options.cache === "refresh";
  const plain =
    options.check === undefined &&
    options.config === undefined &&
    options.typecheck !== false &&
    options.bundleInputInventory === undefined;
  if (!cached || !plain) return Option.none();
  const runtime = options.runtime ?? defaultBuildRuntime();
  return Option.some({ projectRoot, buildDirectory, runtime, configPath: options.configPath });
}

/**
 * The result of a build that had nothing to do.
 * @param projectRoot - Absolute project root.
 * @param buildDirectory - Absolute output directory, left as it was.
 * @param recorded - The recorded result of the build that wrote it.
 * @returns The recorded result, marked up to date.
 */
function upToDateResult(
  projectRoot: string,
  buildDirectory: string,
  recorded: BuildRecord["result"],
): BuildResult {
  return Object.freeze({ ok: true, projectRoot, buildDirectory, ...recorded, upToDate: true });
}

/**
 * Builds a project at its established Promise boundary.
 * @param options - Build and compiler settings, including caller cancellation.
 * @returns A published cohort or diagnostic failure after staged cleanup completes.
 */
export function buildProject(options: BuildOptions = {}) {
  return runCliEffect(buildProjectEffect(options), buildCapabilitiesLayer, options.signal);
}

/** Legacy alias for the public build boundary. */
export const runBuild = buildProject;
