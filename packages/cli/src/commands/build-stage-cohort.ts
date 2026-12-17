/**
 * Reads and validates the compiler cohort once for a build stage. Graph semantics
 * remain owned by the graph validator; source rebasing and activation hashing
 * precede writes so all later steps consume the same accepted identity.
 */
import { dirname, join } from "node:path";
import { Effect, Schema } from "effect";
import { createRuntimeActivationFingerprint, DEFAULT_TOOLING_CONFIG } from "../compiler/index.js";
import { hashGraph, validateGraphShapeEffect, type ApplicationGraph } from "relkit/graph";
import { cliAdapterError, cliTry } from "../cli-errors.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { assertRuntimeIntegrationPlan } from "./build-cohort.js";
import { parseJobsManifest } from "./build-jobs.js";
import { rebaseManifest } from "./build-support.js";
import { preparedRuntimeManifest } from "./build-prepared-manifest.js";
import { captureProductionDependencies } from "./build-production-dependencies.js";
import { keepsGeneration, keptServerDirectory } from "./build-stage-reuse.js";
import { selectedHttpCapabilities } from "relkit/runtime-hono/transports";
import type { BuildStageCohort, BuildStageInputs } from "./build.types.js";

/**
 * Captures validated graph, manifest and plans without publishing executable data.
 * @param input - Accepted check, owned stage and final publication directory.
 * @returns Lazy coherent stage data requiring filesystem authority; native and
 * validator rejections stay typed, while defects and interruption propagate.
 */
export const loadBuildStageCohort = Effect.fn("Project.buildCohort")(function* (
  input: BuildStageInputs,
) {
  const { projectRoot, stage, checked } = input;
  // A development stage takes the graph its check just validated; the hash below still proves it
  // is that graph. A build validates it again (design D9).
  const graph =
    input.options.mode === "development"
      ? yield* cliTry(
          "build.graph.json",
          () => JSON.parse(checked.outputs.graph) as ApplicationGraph,
        )
      : yield* parseBuildGraph(checked.outputs.graph, projectRoot);
  const graphHash = hashGraph(graph);
  if (graphHash !== checked.graphHash)
    return yield* cliAdapterError("build.graphHash", new Error("Graph changed before build."));
  const jobsManifest = yield* cliTry("build.jobsManifest", () =>
    parseJobsManifest(checked.outputs.jobsManifest),
  );
  const manifestSource = yield* loadManifestSource(
    input,
    graph,
    keepsGeneration(input, { graph, jobsManifest })
      ? keptServerDirectory(projectRoot)
      : join(input.buildDirectory, "server"),
  );
  yield* cliTry("build.integrationPlan", () =>
    assertRuntimeIntegrationPlan(graphHash, checked.outputs.runtimeIntegrations),
  );
  const activationFingerprint = yield* stageActivation(input, graphHash, manifestSource);
  const tooling = checked.config ?? DEFAULT_TOOLING_CONFIG;
  const httpCapabilities = selectedHttpCapabilities({
    apiDocs: { ...tooling.server.apiDocs, mode: input.options.mode ?? "production" },
    mcp: {
      enabled: tooling.server.mcp,
      ...("mcpAuth" in tooling.server && tooling.server.mcpAuth !== undefined
        ? { auth: tooling.server.mcpAuth }
        : {}),
    },
    agUi: tooling.server.agUi ?? false,
  });
  const productionDependencies = yield* captureProductionDependencies(
    projectRoot,
    checked.outputs.runtimeIntegrations,
    graph,
    httpCapabilities,
  );

  return {
    productionDependencies,
    graph,
    graphHash,
    jobsManifest,
    manifestSource,
    activationFingerprint,
    tooling,
    serverDirectory: join(stage, "server"),
  } satisfies BuildStageCohort;
});

/**
 * Rebases the checked executable source while retaining the selected preparation partition.
 * @param input - Accepted check and build options.
 * @param graph - Validated graph.
 * @param serverDirectory - Directory the manifest runs from: the published `server/`, or a kept
 *   generation's.
 * @returns The rebased source.
 */
const loadManifestSource = Effect.fn("Project.buildManifestSource")(function* (
  input: BuildStageInputs,
  graph: ApplicationGraph,
  serverDirectory: string,
) {
  const files = yield* CliFileSystem;
  const path = join(input.checked.generatedDirectory, "runtime.manifest.ts");
  const text = yield* files.readText(path);
  const source =
    input.options.bundleInputInventory === undefined
      ? text
      : preparedRuntimeManifest(text, graph, input.projectRoot, dirname(path));
  return rebaseManifest(source, input.projectRoot, dirname(path), serverDirectory);
});

/**
 * Hashes the exact accepted executable manifest and runtime plans together.
 * @param input - Accepted compiler outputs.
 * @param graphHash - Already validated semantic graph identity.
 * @param manifestSource - Manifest rebased for the publication directory.
 * @returns Lazy activation identity or typed pure-library rejection.
 */
function stageActivation(input: BuildStageInputs, graphHash: string, manifestSource: string) {
  const outputs = input.checked.outputs;
  return cliTry("build.fingerprint", () =>
    createRuntimeActivationFingerprint({
      graphHash,
      manifestSource,
      ...(outputs.jobsManifest === undefined ? {} : { jobsManifestSource: outputs.jobsManifest }),
      runtimeIntegrationsPlanSource: outputs.runtimeIntegrations,
      ...schemaLibrariesHash(outputs.runtimeActivation),
    }),
  );
}

/**
 * Carries the compiler's schema-library hash into the build's fingerprint.
 * @param source - Compiler runtime activation JSON, or empty when not activatable.
 * @returns The hash field, or nothing when the app uses no third-party schema library.
 */
function schemaLibrariesHash(source: string): { readonly schemaLibrariesHash?: string } {
  if (source.trim() === "") return {};
  const value = (JSON.parse(source) as { schemaLibrariesHash?: unknown }).schemaLibrariesHash;
  return typeof value === "string" ? { schemaLibrariesHash: value } : {};
}

/**
 * Decodes compiler JSON and grants graph authority after its owner validates it.
 * @param source - Compiler graph bytes.
 * @param projectRoot - Authored source containment root for semantic validation.
 * @returns Lazy validated graph or typed native/semantic rejection.
 */
function parseBuildGraph(source: string, projectRoot: string) {
  return cliTry("build.graph.json", () =>
    Schema.decodeUnknownSync(Schema.Json)(JSON.parse(source)),
  ).pipe(
    Effect.flatMap((value) =>
      validateGraphShapeEffect(value, projectRoot).pipe(
        Effect.mapError((error) => cliAdapterError("build.graph", error)),
        // The complete owning validator returns void; only its success proves this graph intersection.
        Effect.map(() => value as typeof value & ApplicationGraph),
      ),
    ),
  );
}
