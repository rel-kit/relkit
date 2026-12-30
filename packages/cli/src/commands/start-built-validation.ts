/** Names what is wrong with a build before `relkit start` runs it. */
import { relative } from "node:path";
import { Effect } from "effect";
import { causeOf, type FailureInput } from "relkit/diagnostics/failure";
import {
  cliAdapterError,
  isMissingFile,
  type CliAdapterError,
  type CliFailureError,
} from "../cli-errors.js";
import { fail, failWith } from "../cli-failure.js";

/** Every broken or stale build is made again the same way. */
const REBUILD = { text: "Build the application again.", command: "relkit build" } as const;

/**
 * Builds the failure of a build whose files are not from this version of RelKit, or not from the
 * same build.
 * @param input - What differs, with the value found and the one expected.
 * @returns The failure, which says to build again.
 */
export function mismatchedBuild(
  input: Pick<FailureInput, "message" | "found" | "expected">,
): CliFailureError {
  return failWith({ code: "RELKIT_START_BUILD_MISMATCH", ...input, fix: REBUILD });
}

/**
 * Builds the failure of a build file that is not what `relkit build` writes.
 * @param input - What is wrong with the file.
 * @returns The failure, which says to build again.
 */
export function brokenBuild(
  input: Pick<FailureInput, "message" | "found" | "expected" | "causes">,
): CliFailureError {
  return failWith({ code: "RELKIT_START_BUILD_INVALID", ...input, fix: REBUILD });
}

/**
 * Turns an absent build file into the product failure that names `relkit build`.
 * @param buildDirectory - Selected emitted build root.
 * @param file - Artifact the reader could not find, relative to the build root.
 * @returns A recovery for the read; other failures pass through unchanged.
 */
export function buildMissing(buildDirectory: string, file: string) {
  return (error: CliAdapterError): Effect.Effect<never, CliAdapterError> => {
    if (!isMissingFile(error)) {
      return Effect.fail(error);
    }

    const shown = relative(process.cwd(), buildDirectory);
    const path = shown.startsWith("..") ? buildDirectory : shown;
    const message =
      file === "application.graph.json"
        ? `No build found in ${path}`
        : `The build in ${path} is incomplete: ${file} is missing`;

    return Effect.fail(
      cliAdapterError("start.build.missing", fail("RELKIT_START_BUILD_MISSING", message)),
    );
  };
}

/**
 * Requires the version this RelKit writes.
 * @typeParam Actual - The value read from the build, compared as it is.
 * @param actual - Version found in the build.
 * @param expected - Version of the installed RelKit.
 * @param label - What has the version, such as `graph contract`.
 * @throws A `RELKIT_START_BUILD_MISMATCH` failure for any other version.
 */
export function expectVersion<Actual>(actual: Actual, expected: number, label: string): void {
  if (actual !== expected) {
    throw mismatchedBuild({
      message: `The build was made by another version of RelKit: its ${label} version differs.`,
      found: actual === undefined ? "no version" : `version ${String(actual)}`,
      expected: `version ${expected}`,
    });
  }
}

/**
 * Parses a file of the build without trusting its shape.
 * @param source - The text.
 * @param file - Its path in the build.
 * @returns The parsed value.
 * @throws A `RELKIT_START_BUILD_INVALID` failure for text that is not JSON.
 */
export function parseArtifact(source: string, file: string): unknown {
  try {
    return JSON.parse(source) as unknown;
  } catch (error) {
    throw brokenBuild({
      message: `The build file ${file} is not valid JSON.`,
      causes: [causeOf(error, "RELKIT_START_BUILD_INVALID")],
    });
  }
}

/**
 * Reads the version field of a parsed file.
 * @typeParam Value - The parsed value, narrowed here.
 * @param value - The parsed value.
 * @returns The version, or undefined.
 */
export function versionOf<Value>(value: Value): unknown {
  return isRecord(value) ? value.version : undefined;
}

/**
 * Requires that a file belongs to the built graph.
 * @typeParam Value - The parsed value, narrowed here.
 * @param value - The parsed file.
 * @param graphHash - Hash of the built graph.
 * @param file - Path of the file in the build.
 * @throws A `RELKIT_START_BUILD_MISMATCH` failure for the file of another build.
 */
export function expectGraphHash<Value>(value: Value, graphHash: string, file: string): void {
  const found = isRecord(value) ? value.graphHash : undefined;
  if (found !== graphHash) {
    throw mismatchedBuild({
      message: `The build has files of two builds: ${file} does not belong to application.graph.json.`,
      found: found === undefined ? "no graph hash" : String(found),
      expected: graphHash,
    });
  }
}

function isRecord<Value>(value: Value): value is Value & Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
