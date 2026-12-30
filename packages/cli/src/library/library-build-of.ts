/**
 * Chooses the library build for `relkit build` (design D20, Labs): once the check has passed, a
 * project with an exported service runs its deferred type-check, so type errors print as
 * diagnostics, then builds its library; an application builds as before.
 */
import { join } from "node:path";
import { Effect, Option } from "effect";
import { buildFailure } from "../commands/build-result.js";
import { buildFailureDiagnostics } from "../commands/build-failure-diagnostics.js";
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
  const { ok, diagnostics } = Option.isSome(typecheck) ? (yield* typecheck.value).result : checked;
  if (!ok) return Option.some(buildFailure(projectRoot, dist, diagnostics));
  const built = yield* buildLibraryEffect({
    projectRoot,
    graphText: checked.outputs.graph,
    exports,
  }).pipe(
    Effect.catch((error) =>
      Effect.succeed(
        buildFailure(projectRoot, dist, [
          ...diagnostics,
          ...buildFailureDiagnostics(error, projectRoot),
        ]),
      ),
    ),
  );

  return Option.some(built);
});
