/**
 * Coordinates materialization, production bundling and atomic publication of one accepted
 * build cohort. The caller owns stage rollback; interruption wins before the
 * publication transaction, and no partial executable stage becomes current.
 */
import { Effect } from "effect";
import { observeCli } from "../cli-runtime.js";
import { activateBuildEffect } from "./build-activation.js";
import { bundleServerEffect } from "./build-support.js";
import { linkFrameworkModules } from "./build-module-links.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { join } from "node:path";
import { buildArtifacts } from "./build-manifest.js";
import { loadBuildStageCohort } from "./build-stage-cohort.js";
import { writeBuildAssets, writeBuildMetadata, writeBuildServer } from "./build-stage-files.js";
import type { BuildResult, BuildStageCohort, BuildStageInputs } from "./build.types.js";
import { keepsGeneration, stageKeptGeneration } from "./build-stage-reuse.js";
import { defaultBuildRuntime } from "../runtime/index.js";

/**
 * Publishes a complete stage after validation and native bundling succeed.
 * @param input - Owned stage, accepted check and immutable build options.
 * @returns Lazy successful build requiring filesystem/compiler/process authority;
 * typed adapter failures, defects and interruption remain visible to rollback.
 */
export const stageBuildEffect = Effect.fn("Project.stageBuild")(function* (
  input: BuildStageInputs,
) {
  const cohort = yield* fillStageEffect(input);
  return yield* activateStage(input, cohort);
});

/**
 * Fills a stage without publishing it, so a build can still discard it (design D11).
 * @param input - Owned stage, accepted check and immutable build options.
 * @returns The loaded cohort once every file of the stage is written.
 */
export const fillStageEffect = Effect.fn("Project.fillStage")(
  function* (input: BuildStageInputs) {
    const cohort = yield* loadBuildStageCohort(input);
    if (keepsGeneration(input, cohort)) {
      yield* stageKeptGeneration(input, cohort);

      return cohort;
    }
    yield* writeBuildAssets(input, cohort);
    yield* writeBuildServer(input, cohort);
    // Development runs server/index.ts directly, so a save never runs the production bundler;
    // the generation keeps the framework links the bundler would otherwise have resolved.
    const development = input.options.mode === "development";
    if (development)
      yield* linkFrameworkModules(
        yield* CliFileSystem,
        join(cohort.serverDirectory, "node_modules"),
        input.projectRoot,
      );
    else
      yield* bundleServerEffect(
        cohort.serverDirectory,
        input.projectRoot,
        development,
        input.options.bundleInputInventory,
        Object.keys(cohort.productionDependencies),
        input.options.runtime ?? defaultBuildRuntime(),
      );
    yield* writeBuildMetadata(input, cohort);

    return cohort;
  },
  (effect, _input: BuildStageInputs) => observeCli("build.stage", effect),
);

/**
 * Publishes a filled stage.
 * @param input - Stage inputs.
 * @param cohort - Loaded cohort.
 * @returns The build result.
 */
export const activateStage = Effect.fn("Project.activateStage")(function* (
  input: BuildStageInputs,
  cohort: BuildStageCohort,
) {
  // Pending cancellation must win before the short publication transaction.
  yield* Effect.yieldNow;
  yield* activateBuildEffect(input.stage, input.buildDirectory);

  return Object.freeze({
    ok: true,
    projectRoot: input.projectRoot,
    buildDirectory: input.buildDirectory,
    graphHash: cohort.graphHash,
    activationFingerprint: cohort.activationFingerprint,
    diagnostics: input.checked.diagnostics,
    artifacts: buildArtifacts(cohort.jobsManifest !== undefined),
  }) satisfies BuildResult;
});
