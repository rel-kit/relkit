/** Reads and writes the project files of `relkit docker`, and says what a failed run wrote. */
import { join } from "node:path";
import { Effect, Ref } from "effect";
import {
  cliOriginalError,
  isMissingFile,
  type CliAdapterError,
  type CliFailureError,
} from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";
import { CliFileSystem } from "../services/filesystem.service.js";

/**
 * Reads a file of the project that may not be there.
 * @param root - Absolute project root.
 * @param path - Path under the root.
 * @returns The text, or none without the file. A file that is there and cannot be read fails: taken
 *   for absent, it would be replaced.
 */
export const readProjectFile = Effect.fn("Cli.docker.read")(function* (root: string, path: string) {
  const files = yield* CliFileSystem;

  return yield* files.readText(join(root, path)).pipe(
    Effect.asSome,
    Effect.catchIf(isMissingFile, () => Effect.succeedNone),
  );
});

/** What one run did to the project. */
export interface WrittenFiles {
  /** The paths it wrote, in order. */
  readonly complete: readonly string[];
  /** The path whose write began and failed: the file may be cut short. */
  readonly incomplete?: string;
}

/** A run that wrote nothing yet. */
export const NOTHING_WRITTEN: WrittenFiles = { complete: [] };

/**
 * Writes a file of the project and notes its path.
 * @param root - Absolute project root.
 * @param written - What this run did.
 * @returns A write of one path.
 */
export function projectFileWriter(root: string, written: Ref.Ref<WrittenFiles>) {
  return Effect.fn("Cli.docker.write")(function* (path: string, content: string) {
    const files = yield* CliFileSystem;
    yield* files
      .writeText(join(root, path), content)
      .pipe(
        Effect.tapError((error) =>
          openedFile(error)
            ? Ref.update(written, (before) => ({ ...before, incomplete: path }))
            : Effect.void,
        ),
      );
    yield* Ref.update(written, ({ complete }) => ({ complete: [...complete, path] }));
  });
}

/**
 * Adds what is already on the disk to the failure of a run.
 * @typeParam Thrown - The failure, narrowed when its record is read.
 * @param thrown - Why the run stopped.
 * @param written - What it did before.
 * @returns The same failure, which ends with what was written.
 */
export function partialRun<Thrown>(thrown: Thrown, written: WrittenFiles): CliFailureError {
  return failWith({
    ...recordOf(thrown),
    outcome: outcomeOf(written),
  });
}

function outcomeOf({ complete, incomplete }: WrittenFiles): string {
  const files = complete.length === 0 ? "" : `Written before that: ${complete.join(", ")}. `;
  if (incomplete !== undefined) {
    return `${files}${incomplete} may be cut short; restore it before you run the command again.`;
  }

  return files === "" ? "Nothing was written." : `${files}Nothing else was changed.`;
}

/** Whether a failed write got as far as the content: opening the file empties it. */
function openedFile(error: CliAdapterError): boolean {
  const original = cliOriginalError(error);

  return !(original instanceof Error && "syscall" in original && original.syscall === "open");
}
