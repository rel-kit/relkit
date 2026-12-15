/**
 * The kept generations a development session may be running (task 4.1 of `fast-start-and-build`).
 * A stage that links a kept generation records its own path under the generation's `stages/`, as
 * the stage may lie anywhere: the CLI's `.relkit/generated/.dev-*`, or the programmatic session's
 * generated directory. A generation is live while a recorded stage still links its `server`.
 */
import { readdirSync, readFileSync, readlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { Array, Effect, pipe } from "effect";
import { sha256 } from "../cache/cache-hash.js";
import { cacheDirectory } from "../cache/cache-paths.js";

/** Directory of a kept generation that holds its stage records. */
const STAGES = "stages";

/** Record names: a hash. A name with a suffix is a record still being written. */
const RECORD = /^[0-9a-f]{16}$/u;

/**
 * Lists a directory's entry names.
 * @param directory - Directory to read.
 * @returns Names; none when the directory cannot be read.
 */
export function entries(directory: string): readonly string[] {
  try {
    return readdirSync(directory);
  } catch {
    return [];
  }
}

/**
 * Names the record a stage leaves in the kept generation it links.
 * @param kept - Kept generation directory.
 * @param stage - The stage's published directory and the directory it is filled in.
 * @returns The record file and its text: one path per line.
 */
export function stageRecord(
  kept: string,
  stage: { readonly published: string; readonly filled: string },
): { readonly path: string; readonly text: string } {
  const published = resolve(stage.published);
  return {
    path: join(kept, STAGES, sha256(published).slice(0, 16)),
    text: `${published}\n${resolve(stage.filled)}\n`,
  };
}

/**
 * Tells whether a stage links a kept generation. The key, a hash, is compared, so the same
 * project reached through another path still matches.
 * @param stage - Stage directory.
 * @param kept - Kept generation directory.
 * @returns Whether the stage exists and its `server` leads into the generation.
 */
function links(stage: string, kept: string): boolean {
  try {
    return (
      basename(dirname(resolve(stage, readlinkSync(join(stage, "server"))))) === basename(kept)
    );
  } catch {
    return false;
  }
}

/**
 * Tells whether a recorded stage still links a kept generation, published or still being filled.
 * @param record - Record file.
 * @param kept - Kept generation directory.
 * @returns Whether either recorded directory leads into the generation.
 */
function recordLinks(record: string, kept: string): boolean {
  try {
    const stages = readFileSync(record, "utf8").split("\n").filter(Boolean);

    return stages.some((stage) => links(stage, kept));
  } catch {
    return false;
  }
}

/**
 * Lists the complete stage records of a kept generation.
 * @param kept - Kept generation directory.
 * @returns Record files.
 */
function recordsOf(kept: string): readonly string[] {
  return pipe(
    entries(join(kept, STAGES)),
    Array.filter((name) => RECORD.test(name)),
    Array.map((name) => join(kept, STAGES, name)),
  );
}

/**
 * Lists the records of a kept generation whose stage is gone or links elsewhere.
 * @param kept - Kept generation directory.
 * @returns Record files to remove.
 */
export function deadStageRecords(kept: string): Effect.Effect<readonly string[]> {
  return Effect.sync(() => Array.filter(recordsOf(kept), (record) => !recordLinks(record, kept)));
}

/**
 * Collects the kept generations that development stages of a project link.
 * @param projectRoot - Absolute project root.
 * @returns Kept generation directories under `.relkit/cache/generation`.
 */
export function liveKeptGenerations(projectRoot: string): Effect.Effect<ReadonlySet<string>> {
  return Effect.sync(() => {
    const root = join(cacheDirectory(projectRoot), "generation");
    const kept = Array.map(entries(root), (name) => join(root, name));

    return new Set(
      Array.filter(kept, (generation) =>
        Array.some(recordsOf(generation), (record) => recordLinks(record, generation)),
      ),
    );
  });
}
