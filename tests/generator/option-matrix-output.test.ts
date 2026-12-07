/**
 * Verifies JSON creation output, safe formatting and that creation adds no cloud
 * or deployment packages. Decoded metadata is read from published fixtures; fake
 * process authority keeps these option tests free of installation work.
 */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Schema } from "effect";
import {
  generateProject,
  normalizeCreateOptions,
  formatGenerateResult,
} from "../../packages/cli/src/scaffolding/index.ts";
import relkitManifest from "../../packages/relkit/package.json" with { type: "json" };
import { makeRoot, contextFor, createOptions } from "./option-matrix-fixture.js";
import { GeneratedManifest, GeneratedOutput } from "./option-matrix.schemas.js";

const JSON_CREATE_ARGUMENTS = [
  "@scope/json-app",
  "--template=agent",
  "--no-install",
  "--no-git",
  "--no-examples",
  "--directory",
  "projects/json-app",
  "--force-empty-directory",
  "--json",
];

test("normalizes JSON options and keeps generated results JSON-safe", async () => {
  for (const removed of [["--cloud", "aws"], ["--deploy=pulumi"], ["--cloud=none"]])
    expect(() => normalizeCreateOptions(["default-app", ...removed])).toThrow(
      `Unknown create option: ${removed[0]}`,
    );
  const options = normalizeCreateOptions(JSON_CREATE_ARGUMENTS, { json: false });
  expect(options).toMatchObject({
    name: "@scope/json-app",
    template: "agent",
    install: false,
    git: false,
    examples: false,
    directory: "projects/json-app",
    forceEmptyDirectory: true,
    json: true,
  });

  const root = await makeRoot();
  const result = await generateProject(options, contextFor(root));
  const json = Schema.decodeUnknownSync(GeneratedOutput)(JSON.parse(JSON.stringify(result)));
  expect(json).toMatchObject({
    ok: true,
    name: "@scope/json-app",
    installed: false,
    gitInitialized: false,
  });
  expect(json.nextSteps.endpoints).not.toHaveProperty("route");
  expect(json.nextSteps.endpoints).toMatchObject({
    openapi: "http://localhost:3000/_relkit/v1/openapi.json",
  });
  expect(json.nextSteps.endpoints).toMatchObject({
    backend: "http://localhost:3000/_relkit/v1/api-reference",
    apiReference: "http://localhost:3000/_relkit/v1/api-reference",
  });
  expect(formatGenerateResult(json)).toContain("openapi:");
  expect(formatGenerateResult(json)).toContain(
    "backend:   http://localhost:3000/_relkit/v1/api-reference",
  );
  expect(formatGenerateResult(json)).not.toContain("api docs:");
  expect(formatGenerateResult(json)).toContain(
    `Success! Created @scope/json-app at ${result.destination}.`,
  );
  expect(formatGenerateResult(json)).not.toContain("route:");
});

test("adds no cloud host or deployment engine to a generated project", async () => {
  const root = await makeRoot();
  const result = await generateProject(
    createOptions("plain-app", { install: false, git: false }),
    contextFor(root),
  );
  const manifest = Schema.decodeUnknownSync(GeneratedManifest)(
    JSON.parse(await readFile(join(result.destination, "package.json"), "utf8")),
  );
  const config = await readFile(join(result.destination, "relkit.config.ts"), "utf8");
  expect(manifest.dependencies).toMatchObject({ relkit: relkitManifest.version });
  expect(Object.keys(manifest.dependencies)).not.toContain("@relkit/aws");
  expect(Object.keys(manifest.dependencies)).not.toContain("@relkit/pulumi");
  expect(Object.keys(manifest.scripts)).not.toContain("deploy");
  expect(result).not.toHaveProperty("cloud");
  expect(result).not.toHaveProperty("deploy");
  expect(config).not.toContain("deployment");
  expect(config).not.toContain("relkit:create");
});
