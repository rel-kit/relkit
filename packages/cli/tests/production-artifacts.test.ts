/** Verifies the canonical JavaScript startup and complete emitted server context. */
import { expect, test } from "vitest";
import { DEFAULT_TOOLING_CONFIG } from "../src/compiler/index.js";
import {
  buildArtifacts,
  buildManifest,
  buildProductionManifest,
} from "../src/commands/build-manifest.js";
import { serverImportsSource } from "../src/commands/build-server-imports.js";
import type { ServerSourceEmission } from "../src/commands/build-server.types.js";

const emission: ServerSourceEmission = {
  graph: { contractVersion: 1, nodes: [], edges: [] },
  graphHash: "graph",
  activation: { graphHash: "graph", manifestHash: "manifest", runtimeIntegrationsPlanHash: "plan" },
  openapi: {},
  clientContract: {},
  configuration: {
    maxBodyBytes: 1024,
    apiDocs: { enabledInProduction: false },
    clientContract: false,
    mcp: false,
    maxPreviewBytes: 1024,
  },
  options: {
    specializedImports: "",
    jobsManifestImport: "",
    jobsManifestVerification: "",
  },
  agentSource: { imports: "", startup: "", registration: "", release: "" },
};

test("ordinary production emission gives the lazy inspector an assignable binding", () => {
  const source = serverImportsSource(emission);
  expect(source).toContain("let InspectorQueryError;");
  expect(source).not.toContain('from "relkit/inspector-api"');
  expect(source).toContain('from "relkit/engine/server-runtime"');
});

test("build metadata names the emitted JavaScript entrypoint", () => {
  const manifest = JSON.parse(
    buildManifest({
      graphHash: "graph",
      activationFingerprint: emission.activation,
      hasJobs: false,
      tooling: DEFAULT_TOOLING_CONFIG,
    }),
  );
  expect(manifest.entrypoint).toBe("server/index.js");
  expect(manifest).not.toHaveProperty("containerEntrypoint");
  expect(manifest).not.toHaveProperty("contextIgnoreFile");
});

test("the build lists no Dockerfile; relkit docker writes the image files", () => {
  expect(buildArtifacts(true)).not.toContain("Dockerfile");
  expect(buildArtifacts(true)).not.toContain(".dockerignore");
  expect(buildArtifacts(true)).toContain("server/start.js");
});

test("production installation declares only exact selected normal dependencies", () => {
  const manifest = JSON.parse(
    buildProductionManifest({ "@relkit/postgres": "0.7.10", inngest: "4.20.0" }),
  );
  expect(manifest.dependencies).toEqual({ "@relkit/postgres": "0.7.10", inngest: "4.20.0" });
  expect(manifest.devDependencies).toBeUndefined();
});
