/** Reads optional doctor metadata and descriptor markers without loading native integrations. */
import { Effect, Schema } from "effect";
import { isDescriptor } from "relkit/contracts";
import { createFailure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";
import { cliTry, isMissingFile } from "../cli-errors.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import { CliFileSystem, fileSystemLayer } from "../services/filesystem.service.js";
import type { PackageJson } from "./doctor.types.js";
import { doctorJsonObject } from "./doctor.schemas.js";

const decodeManifest = Schema.decodeUnknownSync(doctorJsonObject);

/**
 * Reads the project's own manifest, which every other check needs.
 * @param path - The manifest.
 * @returns Its fields, or the record of why there are none.
 */
export const readManifestEffect = Effect.fn("Doctor.readManifest")(function* (path: string) {
  return yield* (yield* CliFileSystem).readText(path).pipe(
    Effect.flatMap((source) => cliTry("doctor.manifest", () => decodeManifest(JSON.parse(source)))),
    Effect.map((manifest) => ({ manifest, failure: undefined })),
    Effect.catch((error) =>
      Effect.succeed({
        manifest: undefined,
        failure: isMissingFile(error)
          ? createFailure({ code: "RELKIT_PROJECT_REQUIRED", message: `There is no ${path}.` })
          : recordOf(error, "RELKIT_PROJECT_MANIFEST_INVALID"),
      }),
    ),
  );
});

/**
 * Reads optional metadata through explicit file authority.
 * @param path - Selected metadata path.
 * @returns A lazy object or undefined for the existing missing/malformed contract.
 */
export const readJsonEffect = Effect.fn("Doctor.readJson")(
  function* (path: string) {
    return yield* (yield* CliFileSystem).readText(path).pipe(
      Effect.flatMap((source) => cliTry("doctor.json", () => JSON.parse(source) as unknown)),
      Effect.map((value) => (Schema.is(doctorJsonObject)(value) ? value : undefined)),
      Effect.catchTag("CliAdapterError", () => Effect.succeed(undefined)),
    );
  },
  (effect) => observeCli("doctor.readJson", effect),
);

/**
 * Preserves optional metadata reads at the Promise edge.
 * @param path - Metadata path.
 * @returns Parsed object, or undefined when unavailable.
 */
export function readJson(path: string): Promise<PackageJson | undefined> {
  return runCliEffect(readJsonEffect(path), fileSystemLayer);
}

/** Preserves the opaque application/defineEnv marker compatibility contract.
 * @param value - Imported descriptor candidate.
 * @returns Whether the application and environment markers are present.
 */
export function isAppDescriptor(value: unknown): boolean {
  if (!isRecord(value) || !isDescriptor(value, "app")) return false;
  const env = Reflect.get(value, "env");
  return isRecord(env) && env.kind === "env-definition";
}

/** Narrows an arbitrary metadata object without interpreting its values.
 * @param value - Candidate boundary object.
 * @returns Whether it is a non-array record.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Selects object fields without granting an unvalidated dependency shape.
 * @param value - Untrusted optional metadata section.
 * @returns The object boundary or an empty section.
 */
export function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}
