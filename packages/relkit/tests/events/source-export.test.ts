/** Guards public event terminology while preserving archived evaluation observations. */
import { expect, test } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import * as eventExports from "../../src/events/index.js";
import * as eventEffects from "../../src/events/effect.js";

type SourceFile = { path: string; text: string };

const repositoryRoot = resolve(import.meta.dirname, "../../../..");
const term = ["sub", "scription"].join("");
const defineName = ["define", "Sub", "scription"].join("");
const pascalTerm = ["Sub", "scription"].join("");
const forbidden = new RegExp(`\\b(?:${defineName}|${term}s?|${pascalTerm}[A-Za-z0-9_-]*)\\b`, "i");
const forbiddenSuffix = new RegExp(`\\.${term}s?\\.ts$`, "i");
const providerInternalPrefixes = [
  "packages/relkit/src/providers-local/",
  "integrations/packages/aws/",
  "tests/contracts/events/provider-internal/",
  "tests/integration/events/provider-internal/",
  "tests/restart/events/provider-internal/",
];
const providerInternalFiles = new Set([
  "packages/relkit/src/inspector-api/observability-utils.ts",
  "packages/relkit/src/observability/stream-subscriber.ts",
  // Observability stream APIs use their established consumer terminology.
  "packages/relkit/src/observability/stream.ts",
  "packages/relkit/src/observability/stream.types.ts",
]);
const realtimeTerminologyFiles = new Set([
  "packages/client/src/react/realtime-hook.ts",
  "packages/client/src/react/realtime-manager.ts",
  "packages/relkit/src/contracts/runtime-limits.ts",
  // Realtime requirement tests name a channel subscription in their titles.
  "packages/client/tests/realtime/identity.test.ts",
  "tests/runtime-rpc/runtime-hono/realtime-access.fixture.ts",
  "tests/runtime-rpc/runtime-hono/realtime-access.test.ts",
  "tests/runtime-rpc/runtime-hono/realtime-limits.test.ts",
  "tests/runtime-rpc/runtime-hono/realtime-replay.test.ts",
]);
const evidencePathPrefix = "tests/jobs/compatibility/evidence/";
const scanRoots = ["apps", "packages", "templates", "tests", ".relkit/generated", ".relkit/build"];
const scanGuardFiles = new Set([
  "packages/relkit/tests/events/source-export.test.ts",
  "tests/e2e/inspector-pages.spec.ts",
  "tests/phase0.test.ts",
]);

function isProviderInternal(path: string): boolean {
  return (
    providerInternalFiles.has(path) ||
    providerInternalPrefixes.some((prefix) => path.startsWith(prefix))
  );
}

function sourceFiles(directory: string): SourceFile[] {
  if (!existsSync(directory)) return [];
  const paths: string[] = [];
  const pending = [directory];
  while (pending.length > 0) {
    const current = pending.pop();
    if (current === undefined) continue;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        if (
          !/^(dist|node_modules|\.turbo|\.relkit|\.next|\.next-packaged|\.blume|\.blume-verify)$/.test(
            entry.name,
          )
        )
          pending.push(path);
      } else if (entry.isFile() && /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|json)$/.test(entry.name)) {
        paths.push(relative(directory, path));
      }
    }
  }
  return paths.sort().map((path) => ({
    path: relative(repositoryRoot, join(directory, path)).replaceAll("\\", "/"),
    text: readFileSync(join(directory, path), "utf8"),
  }));
}

function repositorySources(): SourceFile[] {
  return scanRoots.flatMap((root) => sourceFiles(join(repositoryRoot, root)));
}

function violations(files: readonly SourceFile[]): string[] {
  return files.flatMap(({ path: publishedPath, text }) => {
    const path = publishedPath.replace(/^apps\/docs\/content\/_snippets\/source\//, "");
    if (scanGuardFiles.has(path)) return [];
    const findings: string[] = [];
    if (forbiddenSuffix.test(path)) findings.push(`${path}:source-suffix`);
    if (
      !isProviderInternal(path) &&
      !realtimeTerminologyFiles.has(path) &&
      !path.startsWith(evidencePathPrefix) &&
      !(path.startsWith("tests/agent-evals/results/") && path.endsWith(".json")) &&
      forbidden.test(text)
    ) {
      findings.push(`${path}:source-name`);
    }
    return findings;
  });
}

test("event source and exports keep consumers as event functions", () => {
  expect(violations(repositorySources())).toEqual([]);
  expect(Object.keys(eventExports).some((name) => forbidden.test(name))).toBe(false);
  expect(eventExports).toHaveProperty("defineEvent");
  expect(eventExports).toHaveProperty("defineEventFunction");
  expect(eventExports).not.toHaveProperty("onEvent");
  expect(eventExports).not.toHaveProperty("events");
});

test("keeps Effect operations on their separate entry point", () => {
  expect(eventExports).toHaveProperty("defineEvent");
  expect(eventExports).toHaveProperty("createEventClient");
  expect(eventExports).not.toHaveProperty("defineEventEffect");
  expect(eventExports).not.toHaveProperty("publishEventEffect");
  expect(eventExports).not.toHaveProperty("EventPublisher");
  expect(eventEffects).toHaveProperty("defineEventEffect");
  expect(eventEffects).toHaveProperty("publishEventEffect");
  expect(eventEffects).toHaveProperty("EventPublisher");
});

test("artifact scans reject application names in generated, graph, API, and inspector contracts", () => {
  const generated = `.relkit/generated/application.graph.json`;
  const graph = "packages/relkit/src/graph/model.ts";
  const api = "packages/relkit/src/inspector-api/contracts.ts";
  const inspector = "apps/inspector/src/navigation.tsx";
  const packageName = `@relkit/${term}s`;
  const navigation = `/${term}s`;
  const kind = `${term}Kind`;
  expect(
    violations([
      { path: generated, text: `{"kind":"${term}"}\n` },
      { path: graph, text: `export type NodeKind = "${term}";\n` },
      { path: api, text: `export type ${pascalTerm}Kind = "application";\n` },
      { path: inspector, text: `const href = "${navigation}";\nconst name = "${kind}";\n` },
      { path: "packages/relkit/src/events/index.ts", text: `export * from "${packageName}";\n` },
    ]),
  ).toEqual([
    `${generated}:source-name`,
    `${graph}:source-name`,
    `${api}:source-name`,
    `${inspector}:source-name`,
    "packages/relkit/src/events/index.ts:source-name",
  ]);
});

test("the scan rejects public names but permits allowlisted provider terminology", () => {
  const providerPath = "packages/relkit/src/providers-local/events/broker.ts";
  const publicPath = "packages/relkit/src/events/index.ts";
  expect(
    violations([{ path: providerPath, text: `type ${pascalTerm}Kind = "broker";\n` }]),
  ).toEqual([]);
  expect(
    violations([{ path: publicPath, text: `export type ${pascalTerm}Descriptor = unknown;\n` }]),
  ).toEqual([`${publicPath}:source-name`]);
  expect(violations([{ path: publicPath, text: `export const value = ${defineName};\n` }])).toEqual(
    [`${publicPath}:source-name`],
  );
  expect(
    violations([{ path: `examples/commerce/src/events.${term}.ts`, text: "export {};\n" }]),
  ).toEqual([`examples/commerce/src/events.${term}.ts:source-suffix`]);
});

test("archived evaluation JSON preserves observations without exempting executable sources", () => {
  const historical = `tests/agent-evals/results/retained.json`;
  const executable = `tests/agent-evals/results/retained.ts`;
  expect(violations([{ path: historical, text: `{"observation":"${term}"}` }])).toEqual([]);
  expect(violations([{ path: executable, text: `export const name = "${term}";` }])).toEqual([
    `${executable}:source-name`,
  ]);
});

test("documentation source mirrors retain their original terminology boundary", () => {
  const prefix = "apps/docs/content/_snippets/source/";
  const historical = `${evidencePathPrefix}capability-matrix.json`;
  const executable = "packages/relkit/src/events/index.ts";
  expect(violations([{ path: prefix + historical, text: `{"observation":"${term}"}` }])).toEqual(
    [],
  );
  expect(
    violations([{ path: prefix + executable, text: `export const name = "${term}";` }]),
  ).toEqual([`${executable}:source-name`]);
});
