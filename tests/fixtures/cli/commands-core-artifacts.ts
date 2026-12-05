/** Verifies concrete native build source obligations while respecting optional agent wiring in a minimal graph. */
import { expect } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { scaffoldNative } from "../../../scripts/scaffold-native.js";

const artifactPaths = [
  "application.graph.json",
  "manifest.json",
  "openapi.json",
  "server/index.js",
  "server/index.ts",
  "server/runtime-activation.json",
  "server/runtime-integrations.plan.json",
  "server/runtime.manifest.ts",
  "server/runtime-integrations.ts",
] as const;

/**
 * Reads all deterministic emitted artifacts without executing generated application code.
 * @param root - Test-owned build directory.
 * @returns Exact source/metadata bytes after all native reads settle.
 */
export function readBuildArtifacts(root: string): Promise<readonly string[]> {
  return Effect.runPromise(
    Effect.forEach(artifactPaths, (path) =>
      scaffoldNative("command.artifact.read", () => readFile(join(root, path), "utf8")),
    ),
  );
}

/**
 * Checks actual minimal build obligations without requiring optional model runtime imports.
 * @param artifacts - Ordered native artifact bytes from readBuildArtifacts.
 * @returns Completion or an assertion defect naming the missing obligation.
 */
export function assertBuildArtifacts(artifacts: readonly string[]): void {
  const server = artifacts[4];
  for (const text of [
    "createObservabilityRuntime",
    "materializeEvents",
    "createJobsRuntime",
    "startNativeJobWorker",
    "formatHumanLog(record)",
    'source: request.source ?? "http"',
    "SIGTERM",
  ])
    expect(server).toContain(text);
  for (const text of [
    "RELKIT_TASK_RUNTIME_UNAVAILABLE",
    "invokeAgent",
    "@sentry/bun",
    "__relkit_flush_sentry",
  ])
    expect(server).not.toContain(text);
  expect(artifacts.at(-1)).toContain("runtimeIntegrationModules = []");
}
