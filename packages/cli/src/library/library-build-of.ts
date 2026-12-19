/**
 * Chooses the library build for `relkit build` (design D20, Labs): once the check has passed, a
 * project with an exported service runs its deferred type-check, so type errors print as
 * diagnostics, then builds its library; an application builds as before.
 */
import { join } from "node:path";
import { Effect, Option } from "effect";
import { createDiagnostic } from "relkit/diagnostics";
import { buildFailure } from "../commands/build-result.js";
import type { BuildResult } from "../commands/build.types.js";
import type { CheckResult } from "../commands/check-result.types.js";
import type { DeferredTypecheck } from "../commands/check-deferred.types.js";
import { buildLibraryEffect, exportFilesEffect } from "./library-build.js";

/**
 * Builds a package's library when the project has an `export.ts`.
 * @param options - The project root, the passing check and the type-check it handed over, if any.
 * @returns The library build's result; none for an application.
 */
export const libraryBuildOf = Effect.fn("Library.buildOf")(function* (options: {
  readonly projectRoot: string;
  readonly checked: CheckResult;
  readonly typecheck: Option.Option<DeferredTypecheck>;
}) {
  const { projectRoot, checked, typecheck } = options;
  const exports = yield* exportFilesEffect(projectRoot);
  if (exports.length === 0) return Option.none<BuildResult>();
  const dist = join(projectRoot, "dist");
  if (Option.isSome(typecheck)) {
    const typed = yield* typecheck.value;
    if (!typed.result.ok)
      return Option.some(buildFailure(projectRoot, dist, typed.result.diagnostics));
  }
  const built = yield* buildLibraryEffect({
    projectRoot,
    graphText: checked.outputs.graph,
    exports,
  }).pipe(
    Effect.catchTag("CliAdapterError", (error) =>
      Effect.succeed(
        buildFailure(projectRoot, dist, [
          createDiagnostic({
            code: "RELKIT_BUILD_FAILED",
            severity: "error",
            message: error.message,
          }),
        ]),
      ),
    ),
  );

  return Option.some(built);
});
