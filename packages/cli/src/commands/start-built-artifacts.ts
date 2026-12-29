/** Verifies auxiliary build artifacts and their sealed runtime activation identity. */
import { join } from "node:path";
import { Effect } from "effect";
import {
  canonicalJson,
  RUNTIME_INTEGRATION_PLAN_FILE,
  RUNTIME_INTEGRATION_PLAN_VERSION,
  isRuntimeActivationFingerprint,
  type RuntimeActivationFingerprint,
} from "relkit/contracts";
import { createRuntimeActivationFingerprint } from "../compiler/index.js";
import { causeOf } from "relkit/diagnostics/failure";
import { cliAdapterError, cliTry } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { parseJobsManifest } from "./build-jobs.js";
import {
  brokenBuild,
  buildMissing,
  mismatchedBuild,
  expectVersion,
  parseArtifact,
  versionOf,
  expectGraphHash,
} from "./start-built-validation.js";
import type { BuiltManifest } from "./start-built.types.js";

/** Reads the fixed artifact cohort and validates its stored and recomputed fingerprints. */
export const validateBuiltArtifactsEffect = Effect.fn("BuiltProject.artifacts")(function* (
  buildDirectory: string,
  manifest: BuiltManifest,
  graphHash: string,
) {
  const runtimeManifest = yield* readArtifactEffect(buildDirectory, manifest.runtimeManifestFile);
  const jobsManifestSource =
    manifest.jobsManifestFile === undefined
      ? undefined
      : yield* readArtifactEffect(buildDirectory, manifest.jobsManifestFile);
  yield* cliTry("start.jobs", () => parseJobsManifest(jobsManifestSource)).pipe(
    Effect.mapError((error) =>
      cliAdapterError(
        "start.jobs",
        brokenBuild({
          message: "The build file jobs.manifest.json is not a list of jobs.",
          causes: [causeOf(error, "RELKIT_START_BUILD_INVALID")],
        }),
      ),
    ),
  );
  const activationSource = yield* readArtifactEffect(
    buildDirectory,
    manifest.runtimeActivationFile,
  );
  const activation = yield* cliTry("start.activation", () =>
    parseArtifact(activationSource, manifest.runtimeActivationFile),
  );
  if (!isRuntimeActivationFingerprint(activation)) {
    return yield* Effect.fail(
      cliAdapterError(
        "start.built",
        brokenBuild({
          message: `The build file ${manifest.runtimeActivationFile} does not hold the hashes of a build.`,
        }),
      ),
    );
  }

  const runtimeIntegrations = yield* readBuiltPlansEffect(buildDirectory, manifest, graphHash);
  yield* validateBuiltFingerprintsEffect(manifest, activation, {
    graphHash,
    manifestSource: runtimeManifest,
    ...(jobsManifestSource === undefined ? {} : { jobsManifestSource }),
    runtimeIntegrationsPlanSource: runtimeIntegrations,
    ...(activation.schemaLibrariesHash === undefined
      ? {}
      : { schemaLibrariesHash: activation.schemaLibrariesHash }),
  });
});

/** Checks the runtime-integration plan's version and graph identity. */
const readBuiltPlansEffect = Effect.fn("BuiltProject.plans")(function* (
  buildDirectory: string,
  manifest: BuiltManifest,
  graphHash: string,
) {
  const file = manifest.runtimeIntegrationsPlanFile;
  const runtimeIntegrations = yield* readArtifactEffect(buildDirectory, file);
  const runtimeIntegrationPlan = yield* cliTry("start.integration.json", () =>
    parseArtifact(runtimeIntegrations, file),
  );
  yield* cliTry("start.integration.version", () =>
    expectVersion(
      versionOf(runtimeIntegrationPlan),
      RUNTIME_INTEGRATION_PLAN_VERSION,
      "runtime-integration plan",
    ),
  );
  yield* cliTry("start.integration.hash", () =>
    expectGraphHash(runtimeIntegrationPlan, graphHash, file),
  );
  return runtimeIntegrations;
});

/** Compares both persisted fingerprints before trusting the runtime manifest's graph seal. */
const validateBuiltFingerprintsEffect = Effect.fn("BuiltProject.fingerprints")(function* (
  manifest: BuiltManifest,
  activation: RuntimeActivationFingerprint,
  input: Parameters<typeof createRuntimeActivationFingerprint>[0],
) {
  const expected = createRuntimeActivationFingerprint(input);
  yield* cliTry("start.built", () => {
    expectFingerprint(activation, expected, manifest.runtimeActivationFile);
    expectFingerprint(manifest.activationFingerprint, expected, "manifest.json");
    if (!input.manifestSource.includes(`manifestGraphHash = ${JSON.stringify(input.graphHash)}`)) {
      throw mismatchedBuild({
        message: `The build has files of two builds: ${manifest.runtimeManifestFile} does not belong to application.graph.json.`,
      });
    }
  });
});

/** Which file each hash of a build belongs to. */
const HASHED_FILES = [
  ["graphHash", "application.graph.json"],
  ["manifestHash", "server/runtime.manifest.ts"],
  ["jobsManifestHash", "jobs.manifest.json"],
  ["runtimeIntegrationsPlanHash", `server/${RUNTIME_INTEGRATION_PLAN_FILE}`],
  ["schemaLibrariesHash", "the list of schema libraries"],
] as const satisfies ReadonlyArray<readonly [keyof RuntimeActivationFingerprint, string]>;

/** Names the first file whose content is not the one the build recorded. */
function expectFingerprint(
  recorded: RuntimeActivationFingerprint,
  actual: RuntimeActivationFingerprint,
  file: string,
): void {
  if (canonicalJson(recorded) === canonicalJson(actual)) {
    return;
  }

  const [name, changed] = HASHED_FILES.find(([field]) => recorded[field] !== actual[field]) ?? [];

  throw mismatchedBuild({
    message: `The build changed after it was made: ${changed ?? "a file"} is not the one ${file} records.`,
    ...(name === undefined
      ? {}
      : { found: actual[name] ?? "no hash", expected: recorded[name] ?? "no hash" }),
  });
}

/**
 * Reads a file the manifest names.
 * @param root - Build root.
 * @param path - Its fixed path in the build.
 * @returns The text; an absent file fails as an incomplete build.
 */
const readArtifactEffect = Effect.fn("BuiltProject.artifact")(
  function* (root: string, path: string) {
    return yield* (yield* CliFileSystem)
      .readText(join(root, path))
      .pipe(Effect.catch(buildMissing(root, path)));
  },
  (effect) => observeCli("start.built.artifact", effect),
);
