/**
 * Fills, type-checks and publishes one build stage (design D11). The type-check the check
 * deferred runs beside the bundler; the stage is published only when both succeed, so a type
 * error discards the stage and `.relkit/build` stays the previous build. The stage belongs to the
 * caller's scope: a failure or an interruption removes it. A published build is recorded in
 * `.relkit/cache/build.json` when its check used the cache.
 */
import { dirname, join } from "node:path";
import { Effect, Option, Result } from "effect";
import { observeCli } from "../cli-runtime.js";
import { storeBuildRecordEffect } from "../cache/build-record.js";
import type { BuildRecordTarget } from "../cache/build-record.types.js";
import type { TypecheckDigestRecord } from "../cache/typecheck-cache.types.js";
import { cleanupEffect } from "../services/cleanup.service.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { buildFailure } from "./build-result.js";
import { buildFailureDiagnostics } from "./build-failure-diagnostics.js";
import { activateStage, fillStageEffect } from "./build-stage.js";
import type { BuildOptions, BuildResult, BuildStageInputs } from "./build.types.js";
import type { DeferredTypecheck, DeferredTypecheckResult } from "./check-deferred.types.js";
import type { CheckResult } from "./check-result.types.js";

/** What a build publishes from. */
export interface BuildPublication {
  readonly projectRoot: string;
  readonly buildDirectory: string;
  /** The accepted check, published without its type-check when one was deferred. */
  readonly checked: CheckResult & { readonly graphHash: string };
  readonly options: BuildOptions;
  /** The deferred type-check, or none when the check ran its own. */
  readonly typecheck: Option.Option<DeferredTypecheck>;
  /** Where the build is recorded, or none when its check did not use the cache. */
  readonly record: Option.Option<BuildRecordTarget>;
}

/**
 * Fills a stage and runs the deferred type-check beside it, then publishes the stage.
 * @param publication - The accepted check, its deferred type-check and the build's options.
 * @returns The published build, or the failure of the type-check, the bundler or both.
 */
export const publishBuildEffect = Effect.fn("Project.publishBuild")(function* (
  publication: BuildPublication,
) {
  const { projectRoot, buildDirectory } = publication;
  const files = yield* CliFileSystem;
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const stage = yield* Effect.acquireRelease(
        files.stage(join(dirname(buildDirectory), ".relkit-build-")),
        (stage) => cleanupEffect("build.stage.remove", files.remove(stage)),
      );
      const input: BuildStageInputs = { ...publication, stage };
      // Both end before either decides, so a bundler error never hides the type errors.
      const [typed, filled] = yield* Effect.all(
        [typecheckOf(publication), Effect.result(fillStageEffect(input))],
        { concurrency: 2 },
      );
      const { diagnostics } = typed.result;
      if (Result.isFailure(filled)) {
        return buildFailure(projectRoot, buildDirectory, [
          ...diagnostics,
          ...buildFailureDiagnostics(filled.failure, projectRoot),
        ]);
      } else if (!typed.result.ok) {
        return buildFailure(projectRoot, buildDirectory, diagnostics);
      }

      const checked = { ...input.checked, diagnostics };
      const built = yield* activateStage({ ...input, checked }, filled.success);
      yield* recordBuild(publication, typed.record, built);

      return built;
    }),
  );
});

/**
 * Runs the deferred type-check, or stands in for one the check already ran.
 * @param publication - The build being published.
 * @returns The check with its type diagnostics and the digest its type-check ran under.
 */
function typecheckOf(publication: BuildPublication) {
  return Option.match(publication.typecheck, {
    onNone: () =>
      Effect.succeed<DeferredTypecheckResult>({
        result: publication.checked,
        record: Option.none(),
      }),
    onSome: (typecheck) => typecheck,
  });
}

/**
 * Records a published build for the next build's comparison.
 * @param publication - The build.
 * @param typecheck - The digest its type-check ran under.
 * @param built - Its result.
 * @returns Completion; nothing is recorded without a target or a digest.
 */
function recordBuild(
  publication: BuildPublication,
  typecheck: Option.Option<TypecheckDigestRecord>,
  built: BuildResult,
) {
  const { record } = publication;
  const { graphHash, activationFingerprint } = built;
  if (
    Option.isNone(record) ||
    Option.isNone(typecheck) ||
    graphHash === undefined ||
    activationFingerprint === undefined
  )
    return Effect.void;
  const result = {
    graphHash,
    activationFingerprint,
    diagnostics: built.diagnostics,
    artifacts: built.artifacts,
  };
  return observeCli(
    "build.record",
    storeBuildRecordEffect({ target: record.value, typecheck: typecheck.value, result }),
  );
}
