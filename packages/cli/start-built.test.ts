/** Verifies canonical built artifacts and preserves version, completeness and activation cohort guards. */
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import {
  CONTRACT_VERSION,
  GENERATOR_VERSION,
  GRAPH_VERSION,
  MANIFEST_VERSION,
  RUNTIME_ACTIVATION_FILE,
  RUNTIME_INTEGRATION_PLAN_FILE,
  RUNTIME_INTEGRATION_PLAN_VERSION,
  canonicalJson,
} from "relkit/contracts";
import { createRuntimeActivationFingerprint } from "./src/compiler/index.js";
import { hashGraph, type ApplicationGraph } from "relkit/graph";
import { readBuilt } from "./src/commands/start-built.js";

const roots: string[] = [];

/** Writes a complete test-owned cohort using the production manifest's JavaScript entrypoint. */
async function writeBuiltCohort(root: string) {
  const graph = {
    contractVersion: GRAPH_VERSION,
    appId: "cohort-test",
    nodes: [],
    edges: [],
  } satisfies ApplicationGraph;
  const graphHash = hashGraph(graph);
  const runtimeManifest = `export const manifestGraphHash = ${JSON.stringify(graphHash)} as const;\n`;
  const runtimeIntegrations = `${canonicalJson({
    version: RUNTIME_INTEGRATION_PLAN_VERSION,
    graphHash,
    integrations: [],
  })}\n`;
  const activationFingerprint = createRuntimeActivationFingerprint({
    graphHash,
    manifestSource: runtimeManifest,
    runtimeIntegrationsPlanSource: runtimeIntegrations,
  });
  const manifest = {
    contractVersion: CONTRACT_VERSION,
    generatorVersion: GENERATOR_VERSION,
    graphVersion: GRAPH_VERSION,
    manifestVersion: MANIFEST_VERSION,
    graphHash,
    activationFingerprint,
    graphFile: "application.graph.json",
    runtimeManifestFile: "server/runtime.manifest.ts",
    runtimeActivationFile: `server/${RUNTIME_ACTIVATION_FILE}`,
    runtimeIntegrationsPlanFile: `server/${RUNTIME_INTEGRATION_PLAN_FILE}`,
    entrypoint: "server/index.js",
  };
  await mkdir(join(root, "server"));
  await Promise.all([
    writeFile(join(root, "application.graph.json"), `${canonicalJson(graph)}\n`),
    writeFile(join(root, "manifest.json"), `${canonicalJson(manifest)}\n`),
    writeFile(join(root, "server/index.ts"), "\n"),
    writeFile(join(root, "server/index.js"), "\n"),
    writeFile(join(root, "server/runtime.manifest.ts"), runtimeManifest),
    writeFile(
      join(root, "server", RUNTIME_ACTIVATION_FILE),
      `${canonicalJson(activationFingerprint)}\n`,
    ),
    writeFile(join(root, "server", RUNTIME_INTEGRATION_PLAN_FILE), runtimeIntegrations),
  ]);
  return { graphHash, manifest };
}

test("accepts only the current complete built artifact cohort", async () => {
  const root = await mkdtemp(join(process.cwd(), ".relkit-built-cohort-"));
  roots.push(root);
  const { graphHash, manifest } = await writeBuiltCohort(root);

  await expect(readBuilt(root)).resolves.toMatchObject({ graphHash });

  await writeFile(
    join(root, "server", RUNTIME_INTEGRATION_PLAN_FILE),
    `${canonicalJson({ version: 0, graphHash, integrations: [] })}\n`,
  );
  await expect(readBuilt(root)).rejects.toMatchObject({
    code: "RELKIT_START_BUILD_MISMATCH",
    failure: { found: "version 0", expected: "version 1", fix: { command: "relkit build" } },
  });

  await rm(join(root, "server", RUNTIME_INTEGRATION_PLAN_FILE));
  await expect(readBuilt(root)).rejects.toMatchObject({
    code: "RELKIT_START_BUILD_MISSING",
    message: expect.stringContaining(`server/${RUNTIME_INTEGRATION_PLAN_FILE} is missing`),
  });

  await writeFile(
    join(root, "manifest.json"),
    `${canonicalJson({ ...manifest, graphVersion: GRAPH_VERSION - 1 })}\n`,
  );
  await expect(readBuilt(root)).rejects.toMatchObject({
    code: "RELKIT_START_BUILD_MISMATCH",
    failure: { found: `version ${GRAPH_VERSION - 1}`, expected: `version ${GRAPH_VERSION}` },
  });
});

test("a build whose files are broken or from two builds names the file", async () => {
  const root = await mkdtemp(join(process.cwd(), ".relkit-built-broken-"));
  roots.push(root);
  const { manifest, graphHash } = await writeBuiltCohort(root);
  const activation = `server/${RUNTIME_ACTIVATION_FILE}`;
  const plan = `server/${RUNTIME_INTEGRATION_PLAN_FILE}`;
  const other = `sha256:${"0".repeat(64)}`;
  const cases = [
    ["application.graph.json", '{"nodes":', "INVALID", "application.graph.json is not valid JSON"],
    ["manifest.json", "{", "INVALID", "manifest.json is not valid JSON"],
    [
      "manifest.json",
      canonicalJson({ ...manifest, entrypoint: 1 }),
      "INVALID",
      "manifest.json lacks a field",
    ],
    [
      "application.graph.json",
      canonicalJson({ contractVersion: GRAPH_VERSION, nodes: "none" }),
      "INVALID",
      "application.graph.json does not describe an application",
    ],
    [
      "manifest.json",
      canonicalJson({ ...manifest, graphHash: other }),
      "MISMATCH",
      "manifest.json does not belong to application.graph.json",
    ],
    [activation, "[]", "INVALID", `${activation} does not hold the hashes of a build`],
    [
      plan,
      canonicalJson({ version: RUNTIME_INTEGRATION_PLAN_VERSION, graphHash: other }),
      "MISMATCH",
      `${plan} does not belong to application.graph.json`,
    ],
    ["server/runtime.manifest.ts", "// edited", "MISMATCH", "server/runtime.manifest.ts is not"],
  ] as const;
  for (const [file, text, kind, message] of cases) {
    const before = await readFile(join(root, file), "utf8");
    await writeFile(join(root, file), text);
    await expect(readBuilt(root)).rejects.toMatchObject({
      code: `RELKIT_START_BUILD_${kind}`,
      message: expect.stringContaining(message),
      failure: { fix: { command: "relkit build" } },
    });
    await writeFile(join(root, file), before);
  }
  await expect(readBuilt(root)).resolves.toMatchObject({ graphHash });
});

test("a missing build fails with the build-missing code and the relative path", async () => {
  const root = await mkdtemp(join(process.cwd(), ".relkit-built-missing-"));
  roots.push(root);
  await expect(readBuilt(root)).rejects.toMatchObject({
    code: "RELKIT_START_BUILD_MISSING",
    message: expect.stringContaining(`No build found in ${relative(process.cwd(), root)}`),
  });

  await writeBuiltCohort(root);
  await rm(join(root, "manifest.json"));
  await expect(readBuilt(root)).rejects.toMatchObject({
    code: "RELKIT_START_BUILD_MISSING",
    message: expect.stringContaining("manifest.json is missing"),
  });
});

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});
