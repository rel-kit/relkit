import { resolve } from "node:path";
import { Effect, Schema } from "effect";
import { observeCli } from "../cli-runtime.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { errorMessage } from "../cli-failure.js";
import { cliTry, isMissingFile } from "../cli-errors.js";
import { JobsManifestSchema } from "./jobs.schemas.js";
import type { JobsManifestView } from "./jobs.types.js";
import { JobsCommandError } from "./jobs-error.js";

const MANIFEST = ".relkit/generated/jobs.manifest.json";
const decodeManifest = Schema.decodeUnknownSync(JobsManifestSchema);

/**
 * Reads one existing application-owned JSON input without asserting a domain type.
 * @param projectRoot - Explicit project root.
 * @param path - Existing caller-authorized relative or absolute input path.
 * @returns Untrusted parsed JSON requiring the consumer's protocol validation.
 */
export const readJobsJsonFileEffect = Effect.fn("Jobs.json-file")(
  function* (projectRoot: string, path: string) {
    const files = yield* CliFileSystem;
    const text = yield* files.readText(resolve(projectRoot, path));
    const value: unknown = yield* cliTry("jobs.input-json", () => parseJson(text, path));
    return value;
  },
  (effect) => observeCli("jobs.input-file.workflow", effect),
);

/**
 * Reads the compiler-owned manifest, which a project has once it was checked.
 * @param root - Explicit project root.
 * @returns The accepted projection, or undefined for a project without one. A manifest that is there
 *   and cannot be read or used fails.
 */
export const readJobsManifestEffect = Effect.fn("Jobs.manifest")(
  function* (root: string) {
    const files = yield* CliFileSystem;
    const text = yield* files
      .readText(resolve(root, MANIFEST))
      .pipe(Effect.catchIf(isMissingFile, () => Effect.succeed(undefined)));

    return text === undefined
      ? undefined
      : yield* cliTry("jobs.manifest", () => parseManifest(text));
  },
  (effect) => observeCli("jobs.manifest.workflow", effect),
);

function parseJson(text: string, path: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new JobsCommandError(
      "RELKIT_JOBS_INPUT_INVALID",
      `${path} is not valid JSON: ${errorMessage(error)}`,
    );
  }
}

function parseManifest(text: string): JobsManifestView {
  try {
    return decodeManifest(JSON.parse(text));
  } catch (error) {
    throw new JobsCommandError(
      "RELKIT_JOBS_MANIFEST_INVALID",
      `${MANIFEST} is not a jobs manifest this CLI can read: ${errorMessage(error)}`,
    );
  }
}
