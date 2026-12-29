/** Reads the lines of project files that findings are shown with. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { redactText, type Failure } from "relkit/diagnostics/failure";

/**
 * Creates the source reader of one report. Nothing is read before a finding asks for it, and each
 * file is read once. A secret written in the source is masked, as in every other printed text.
 * @param projectRoot - Root the finding's paths are relative to.
 * @returns A reader that answers nothing for a file it cannot read, such as a removed one.
 */
export function projectSource(projectRoot: string): (file: string) => string | undefined {
  const texts = new Map<string, string | undefined>();

  return (file) => {
    if (!texts.has(file)) {
      texts.set(file, readText(resolve(projectRoot, file)));
    }

    return texts.get(file);
  };
}

function readText(path: string): string | undefined {
  try {
    return redactText(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

/**
 * Adds the source each place of a record is in, so the lines around it print.
 * @param failure - A record, possibly one that came from another process.
 * @param source - Reads a file of the project.
 * @returns The record with the frames it can have; one it brought stays.
 */
export function withFrames(
  failure: Failure,
  source: (file: string) => string | undefined,
): Failure {
  const { where, frame = where === undefined ? undefined : source(where.file), causes } = failure;

  return {
    ...failure,
    ...(frame === undefined ? {} : { frame }),
    ...(causes === undefined ? {} : { causes: causes.map((cause) => withFrames(cause, source)) }),
  };
}
