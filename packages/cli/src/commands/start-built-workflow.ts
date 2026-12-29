/** Validates the built graph and manifest before trusting their fixed production artifact paths. */
import { join } from "node:path";
import { Effect, Schema } from "effect";
import {
  CONTRACT_VERSION,
  GENERATOR_VERSION,
  GRAPH_VERSION,
  MANIFEST_VERSION,
  RUNTIME_ACTIVATION_FILE,
  RUNTIME_INTEGRATION_PLAN_FILE,
} from "relkit/contracts";
import {
  assertProductionGraph,
  hashGraph,
  validateGraphShapeEffect,
  type ApplicationGraph,
} from "relkit/graph";
import { causeOf } from "relkit/diagnostics/failure";
import { cliAdapterError, cliTry } from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import { observeCli } from "../cli-runtime.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { validateBuiltArtifactsEffect } from "./start-built-artifacts.js";
import { builtJsonObject, builtManifestSchema } from "./start-built.schemas.js";
import {
  brokenBuild,
  buildMissing,
  expectGraphHash,
  expectVersion,
  parseArtifact,
} from "./start-built-validation.js";
import type { BuiltManifest } from "./start-built.types.js";

/**
 * Validates structure, fixed paths, versions and activation identity in order.
 * @param buildDirectory - Root containing emitted artifacts.
 * @returns A coherent identity; each native failure retains its original diagnostic.
 */
export const readBuiltWorkflow = Effect.fn("BuiltProject.validate")(
  function* (buildDirectory: string) {
    // Both artifacts' versions are checked before either is validated, so a build from another
    // release fails with the message that says to rebuild.
    const graphValue = yield* readBuiltGraphEffect(buildDirectory);
    const manifest = yield* readBuiltManifestEffect(buildDirectory);
    const graph = yield* validateBuiltGraphEffect(graphValue, buildDirectory);
    const graphHash = hashGraph(graph);
    yield* validateBuiltPathsEffect(buildDirectory, manifest, graphHash);
    yield* validateBuiltArtifactsEffect(buildDirectory, manifest, graphHash);
    return { graphHash, manifest };
  },
  (effect) => observeCli("start.built.validate", effect),
);

/** Reads the built graph and checks its contract version. */
const readBuiltGraphEffect = Effect.fn("BuiltProject.graph")(function* (buildDirectory: string) {
  const files = yield* CliFileSystem;
  const graphValue: unknown = yield* files
    .readText(join(buildDirectory, "application.graph.json"))
    .pipe(
      Effect.catch(buildMissing(buildDirectory, "application.graph.json")),
      Effect.flatMap((source) =>
        cliTry("start.graph.json", () => parseArtifact(source, "application.graph.json")),
      ),
    );
  // The build-specific version diagnostic precedes the general graph validator,
  // whose regeneration hint belongs to authoring rather than production startup.
  yield* cliTry("start.version", () =>
    expectVersion(
      Schema.is(builtJsonObject)(graphValue) ? graphValue.contractVersion : undefined,
      GRAPH_VERSION,
      "graph contract",
    ),
  );
  return graphValue;
});

/** Validates the graph owner contract before promoting untrusted JSON to the graph type. */
const validateBuiltGraphEffect = Effect.fn("BuiltProject.graphShape")(function* (
  graphValue: unknown,
  buildDirectory: string,
) {
  yield* validateGraphShapeEffect(graphValue, buildDirectory).pipe(
    Effect.mapError((error) =>
      cliAdapterError(
        "start.graph",
        brokenBuild({
          message: "The build file application.graph.json does not describe an application.",
          causes: [causeOf(error, "RELKIT_START_BUILD_INVALID")],
        }),
      ),
    ),
  );
  // Promotion follows the graph owner's full structural validator.
  const graph = graphValue as ApplicationGraph;
  yield* cliTry("start.graph.production", () => assertProductionGraph(graph)).pipe(
    Effect.mapError((error) =>
      cliAdapterError(
        "start.graph.production",
        failWith({ code: "RELKIT_RATE_LIMIT_STORE_REQUIRED", message: error.message }),
      ),
    ),
  );
  return graph;
});

/**
 * Checks the manifest's versions before decoding it, so a build from another release fails with
 * the version that says to rebuild rather than a shape error; then decodes its metadata.
 */
const readBuiltManifestEffect = Effect.fn("BuiltProject.manifest")(function* (
  buildDirectory: string,
) {
  const files = yield* CliFileSystem;
  const manifestValue: unknown = yield* files.readText(join(buildDirectory, "manifest.json")).pipe(
    Effect.catch(buildMissing(buildDirectory, "manifest.json")),
    Effect.flatMap((source) =>
      cliTry("start.manifest.json", () => parseArtifact(source, "manifest.json")),
    ),
  );
  const versions = Schema.is(builtJsonObject)(manifestValue) ? manifestValue : {};
  yield* cliTry("start.version", () =>
    expectVersion(versions.contractVersion, CONTRACT_VERSION, "public contract"),
  );
  yield* cliTry("start.version", () =>
    expectVersion(versions.graphVersion, GRAPH_VERSION, "manifest's graph"),
  );
  yield* cliTry("start.version", () =>
    expectVersion(versions.manifestVersion, MANIFEST_VERSION, "runtime manifest"),
  );
  yield* cliTry("start.version", () =>
    expectVersion(versions.generatorVersion, GENERATOR_VERSION, "generator"),
  );
  return yield* Schema.decodeUnknownEffect(builtManifestSchema)(manifestValue).pipe(
    Effect.mapError(() =>
      cliAdapterError(
        "start.manifest",
        brokenBuild({
          message: "The build file manifest.json lacks a field, or has one with another type.",
        }),
      ),
    ),
  );
});

/** Checks cohort identity and fixed emitted paths before any manifest-directed file access. */
const validateBuiltPathsEffect = Effect.fn("BuiltProject.paths")(function* (
  buildDirectory: string,
  manifest: BuiltManifest,
  graphHash: string,
) {
  yield* cliTry("start.built", () => {
    expectGraphHash(manifest, graphHash, "manifest.json");
    expectPaths(manifest);
  });
  const files = yield* CliFileSystem;
  yield* files
    .stat(join(buildDirectory, manifest.entrypoint))
    .pipe(Effect.catch(buildMissing(buildDirectory, manifest.entrypoint)));
});

/** The paths `relkit build` writes; the server runs from no other one. */
const PATHS = [
  ["entrypoint", "server/index.js"],
  ["runtimeManifestFile", "server/runtime.manifest.ts"],
  ["jobsManifestFile", "jobs.manifest.json"],
  ["runtimeActivationFile", `server/${RUNTIME_ACTIVATION_FILE}`],
  ["runtimeIntegrationsPlanFile", `server/${RUNTIME_INTEGRATION_PLAN_FILE}`],
] as const satisfies ReadonlyArray<readonly [keyof BuiltManifest, string]>;

/** Refuses a manifest that names a file outside the ones `relkit build` writes. */
function expectPaths(manifest: BuiltManifest): void {
  for (const [field, expected] of PATHS) {
    const found = manifest[field];
    if (found !== undefined && found !== expected) {
      throw brokenBuild({
        message: `The field ${field} of the build file manifest.json names another file.`,
        found,
        expected,
      });
    }
  }
}
