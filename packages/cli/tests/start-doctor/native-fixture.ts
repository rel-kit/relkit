/** Supplies a canonical JavaScript build cohort for native production-start lifetime tests. */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  canonicalJson,
  CONTRACT_VERSION,
  GENERATOR_VERSION,
  GRAPH_VERSION,
  MANIFEST_VERSION,
  RUNTIME_ACTIVATION_FILE,
  RUNTIME_INTEGRATION_PLAN_FILE,
  RUNTIME_INTEGRATION_PLAN_VERSION,
} from "relkit/contracts";
import { Effect } from "effect";
import { createServerOutput } from "../../src/commands/start-output.js";
import type { HealthCheckedServer } from "../../src/commands/start.types.js";
import { createRuntimeActivationFingerprint } from "../../src/compiler/index.js";
import { hashGraph, type ApplicationGraph } from "relkit/graph";

const source = `const server = Bun.serve({ hostname: "127.0.0.1", port: Number(process.env.PORT), fetch: () => Response.json({ ok: true }) });
process.stdout.write("owned-output");
process.stderr.write("owned-error-output");
process.on("SIGTERM", async () => { await server.stop(true); process.exit(0); });
`;

/**
 * Writes a complete current build cohort with a native health/shutdown process.
 * @param root - Test-owned project root.
 * @param server - Source of the built server.
 * @returns The selected build directory; callers own removal after child cleanup.
 */
export async function nativeStartFixture(root: string, server = source): Promise<string> {
  const directory = join(root, ".relkit/build");
  await mkdir(join(directory, "server"), { recursive: true });
  const graph = {
    contractVersion: GRAPH_VERSION,
    appId: "start-scope",
    nodes: [],
    edges: [],
  } satisfies ApplicationGraph;
  const graphHash = hashGraph(graph);
  const runtimeManifest = `export const manifestGraphHash = ${JSON.stringify(graphHash)} as const;\n`;
  const integrations = canonicalJson({
    version: RUNTIME_INTEGRATION_PLAN_VERSION,
    graphHash,
    integrations: [],
  });
  const activation = createRuntimeActivationFingerprint({
    graphHash,
    manifestSource: runtimeManifest,
    runtimeIntegrationsPlanSource: integrations,
  });
  const manifest = {
    contractVersion: CONTRACT_VERSION,
    generatorVersion: GENERATOR_VERSION,
    graphVersion: GRAPH_VERSION,
    manifestVersion: MANIFEST_VERSION,
    graphHash,
    activationFingerprint: activation,
    entrypoint: "server/index.js",
    runtimeManifestFile: "server/runtime.manifest.ts",
    runtimeActivationFile: `server/${RUNTIME_ACTIVATION_FILE}`,
    runtimeIntegrationsPlanFile: `server/${RUNTIME_INTEGRATION_PLAN_FILE}`,
  };
  await Promise.all([
    writeFile(join(directory, "application.graph.json"), canonicalJson(graph)),
    writeFile(join(directory, "manifest.json"), canonicalJson(manifest)),
    writeFile(join(directory, "server/index.ts"), server),
    writeFile(join(directory, "server/index.js"), server),
    writeFile(join(directory, "server/runtime.manifest.ts"), runtimeManifest),
    writeFile(join(directory, "server", RUNTIME_ACTIVATION_FILE), canonicalJson(activation)),
    writeFile(join(directory, "server", RUNTIME_INTEGRATION_PLAN_FILE), integrations),
  ]);
  return directory;
}

/**
 * Stands in for a server process that runs and prints nothing.
 * @returns The process as the health checks read it.
 */
export function runningServer(): HealthCheckedServer {
  const output = createServerOutput(false);

  return {
    child: { exitCode: null, signalCode: null, exited: new Promise(() => undefined) },
    output,
    settledOutput: Effect.succeed(output),
  };
}
