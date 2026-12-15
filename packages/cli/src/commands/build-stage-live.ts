/**
 * The kept generations a development session may be running (task 4.1 of `fast-start-and-build`).
 * Each stage of a session under `.relkit/generated/.dev-*` links its `server` directory to a kept
 * generation, and a stage exists until its candidate is gone, so its generation must stay.
 */
import { readdirSync, readlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Effect } from "effect";

/**
 * Lists a directory's entry names.
 * @param directory - Directory to read.
 * @returns Names; none when the directory cannot be read.
 */
function entries(directory: string): readonly string[] {
  try {
    return readdirSync(directory);
  } catch {
    return [];
  }
}

/**
 * Reads where a stage's `server` link leads.
 * @param stage - Stage directory.
 * @returns The kept generation directory, or undefined when the stage links none.
 */
function linkedGeneration(stage: string): string | undefined {
  try {
    return dirname(resolve(stage, readlinkSync(join(stage, "server"))));
  } catch {
    return undefined;
  }
}

/**
 * Collects the kept generations that development stages of a project link.
 * @param projectRoot - Absolute project root.
 * @returns Kept generation directories, as the stages name them.
 */
export function liveKeptGenerations(projectRoot: string): Effect.Effect<ReadonlySet<string>> {
  return Effect.sync(() => {
    const generated = join(projectRoot, ".relkit", "generated");
    const live = new Set<string>();
    for (const session of entries(generated).filter((name) => name.startsWith(".dev-")))
      for (const generation of entries(join(generated, session))) {
        const kept = linkedGeneration(join(generated, session, generation));
        if (kept !== undefined) live.add(kept);
      }
    return live;
  });
}
