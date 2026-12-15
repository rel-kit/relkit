/**
 * The files a check writes beside its artifacts (declaration registries, route and template
 * checks). On a miss they are recorded as the check writes them; on a hit they are written again
 * where their content differs, so a deleted generated file comes back.
 */
import { join } from "node:path";
import { Effect } from "effect";
import { CliCompiler } from "../services/compiler.service.js";
import type { CompilerCapabilities } from "../services/compiler.types.js";
import type { PreparedCheck } from "../commands/check.types.js";
import type { CachedCheck } from "./cache.types.js";

/**
 * Restores a stored check: writes each recorded file whose content differs.
 * @param projectRoot - Absolute project root.
 * @param check - Stored check.
 * @returns The prepared check, ready to be published as a fresh one would be.
 */
export const restoreCheckEffect = Effect.fn("Cache.restoreCheck")(function* (
  projectRoot: string,
  check: CachedCheck,
) {
  const compiler = yield* CliCompiler;
  yield* Effect.forEach(
    check.writes,
    (write) => compiler.writeChanged(join(projectRoot, write.path), write.text),
    { concurrency: 4, discard: true },
  );
  return {
    projectRoot,
    outputDirectory: join(projectRoot, check.config.generatedDirectory),
    diagnostics: check.diagnostics,
    outputs: check.outputs,
    ...(check.graphHash === undefined ? {} : { graphHash: check.graphHash }),
    config: check.config,
  } satisfies PreparedCheck;
});

/**
 * Wraps the compiler so every file the check writes beside its artifacts is recorded.
 * @param compiler - The compiler the check uses.
 * @param writes - Map that receives absolute path and text; the last write of a path wins.
 * @returns The same compiler with a recording `writeChanged`.
 */
export function recordingCompiler(
  compiler: CompilerCapabilities,
  writes: Map<string, string>,
): CompilerCapabilities {
  return {
    ...compiler,
    writeChanged: (path, content) =>
      compiler.writeChanged(path, content).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            writes.set(path, content);
          }),
        ),
      ),
  };
}
