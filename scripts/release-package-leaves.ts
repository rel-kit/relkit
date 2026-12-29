/**
 * Lists intentional package leaves checked before release and packed smoke tests.
 * Conditions preserve existing native adapters and add prepared-development
 * boundaries without exporting unrelated source or acquiring runtime resources.
 */
import { agentAdapterFiles } from "./first-party-exports.js";
import type { ReleaseExports } from "./release-package-contract.types.js";

/** Declared leaves supplement each package's standard root export. */
export const packageLeafExports: Readonly<Record<string, ReleaseExports>> = {
  "create-relkit": {
    "./cli": esm("cli"),
    "./launcher": esm("launcher"),
    "./add-transaction-files": esm("add-transaction-files"),
    "./add-types": esm("add-types"),
    "./build-catalog": esm("build-catalog"),
    "./generate": esm("generate"),
    "./generate-process": esm("generate-process"),
    "./generator-cleanup": esm("generator-cleanup"),
    "./generator-errors": esm("generator-errors"),
    "./generator-filesystem": esm("generator-filesystem"),
    "./generator-filesystem.types": esm("generator-filesystem.types"),
    "./generator-paths": esm("generator-paths"),
    "./generator-process": esm("generator-process"),
    "./generator-process.types": esm("generator-process.types"),
    "./generator-prompt": esm("generator-prompt"),
    "./generator-runtime": esm("generator-runtime"),
    "./nested-result": esm("nested-result"),
    "./options": esm("options"),
    "./package-manager": esm("package-manager"),
    "./progress-line": esm("progress-line"),
    "./project-manifest.schemas": esm("project-manifest.schemas"),
    "./prompt-driver": esm("prompt-driver"),
    "./prompt-driver.types": esm("prompt-driver.types"),
    "./scaffold-catalog": esm("scaffold-catalog"),
    "./scaffold-catalog.types": esm("scaffold-catalog.types"),
    "./validate-paths": esm("validate-paths"),
    "./written-files": esm("written-files"),
    "./catalog-resolution": {
      types: "./src/catalog-resolution.ts",
      bun: "./src/catalog-resolution.ts",
      default: "./dist/catalog-resolution.js",
    },
  },
  contracts: { "./operation": esm("operation"), "./jobs": esm("jobs") },
  "runtime-effect": { "./logger": esm("logger") },
  "inspector-api": { "./connection": esm("connection") },
  events: { "./effect": esm("effect") },
  jobs: { "./adapter": esm("adapter"), "./server": esm("server") },
  cli: {
    "./scaffolding": esm("scaffolding/index"),
    "./help": esm("cli-help-model"),
    "./editor": { types: "./dist/editor.d.ts", require: "./dist/editor.cjs" },
    "./tooling": esm("tooling"),
  },
  compiler: { "./editor": esm("editor") },
  diagnostics: {
    "./codes": esm("codes/index"),
    "./failure": esm("failure/index"),
    "./failure-printer": esm("failure-printer/index"),
  },
  engine: { "./server-runtime": esm("server-runtime") },
  provider: { "./dependencies": esm("dependency-preflight.service") },
  config: { "./resolution": esm("resolution") },
  functions: { "./descriptor-factory": esm("descriptor-factory") },
  client: {
    "./server/tanstack-query": {
      types: "./dist/server-context.d.ts",
      bun: "./dist/server-context.js",
      node: "./dist/server-context.js",
    },
    "./server": {
      types: "./dist/server.d.ts",
      bun: "./dist/server.js",
      node: "./dist/server.js",
    },
    "./tanstack-query": esm("tanstack-query"),
    "./react": esm("react/index"),
    "./jobs": esm("jobs/index"),
    "./build/next": { ...esm("build/next"), default: "./dist/build/next.js" },
    "./build/vite": { ...esm("build/vite"), default: "./dist/build/vite.js" },
  },
  "better-auth": { "./react": esm("react") },
  realtime: { "./operation-id": esm("operation-id"), "./provider": esm("provider") },
  runtime: {
    "./bun": esm("bun/index"),
    "./bun/sqlite": esm("bun/sqlite-dialect"),
    "./node": esm("node/index"),
    "./node/sqlite": esm("node/sqlite-dialect"),
  },
  database: {
    "./migrations": esm("migrations"),
    "./server": esm("server"),
  },
  "runtime-hono": {
    "./prepared": esm("prepared-app"),
    "./transports": esm("selected-transports"),
    "./mcp": esm("mcp"),
    "./ag-ui": esm("agent-protocol"),
    "./scalar": esm("scalar"),
  },
  agents: {
    "./adapter": esm("adapter"),
    "./client-events": esm("client-events"),
    ...deprecatedAgentLeaves(),
    "./capture": esm("capture"),
    "./state-control-requests.types": esm("state-control-requests.types"),
    "./state-provider.types": esm("state-provider.types"),
    "./state-receipts.types": esm("state-receipts.types"),
    "./state-thread-requests.types": esm("state-thread-requests.types"),
    "./thread-transition": esm("thread-transition"),
  },
  langchain: {
    "./runtime": esm("runtime"),
    "./continuation-validation": esm("continuation-validation"),
    "./testing": esm("testing/agents"),
  },
  testing: {
    "./fakes": esm("fakes"),
    "./agents-conformance": esm("agents-conformance"),
    "./conformance": esm("conformance"),
    "./cache-conformance": esm("cache-conformance"),
    "./buckets-conformance": esm("buckets-conformance"),
    "./emails-conformance": esm("emails-conformance"),
    "./push-conformance": esm("push-conformance"),
    "./realtime-conformance": esm("realtime-conformance"),
    "./events-conformance": esm("events-conformance"),
    "./jobs-conformance": esm("jobs-conformance"),
    "./runtime-conformance": esm("runtime-conformance"),
    "./jobs-utils": esm("jobs-utils"),
    "./runtime-clock": esm("runtime-clock"),
    "./testing-owner": esm("testing-owner"),
    "./work-ownership": esm("work-ownership"),
    "./better-auth": esm("better-auth"),
  },
  "observability-local": {
    "./worker": esm("local/worker"),
  },
  observability: {
    "./telemetry": esm("telemetry"),
    "./local": esm("local/index"),
    "./early": esm("early-records.service"),
    "./local/record": esm("local/types"),
    "./local/worker-contract": esm("local/worker-contract"),
    "./local/protocol": esm("local/protocol"),
    "./query": esm("query-validation"),
    "./local/queue": esm("local/batch-queue-effect"),
  },
};

/**
 * Specifies the exact declaration and ESM file for a package leaf.
 * @param path - Intentional dist module stem.
 * @returns Pure export conditions; existence is checked by packed validation.
 */
function esm(path: string) {
  return { types: `./dist/${path}.d.ts`, import: `./dist/${path}.js` };
}

/**
 * Points each deprecated per-file agent path at its shim, which re-exports from the adapter.
 * @returns One leaf per file in `agentAdapterFiles`, under `deprecated/`.
 */
function deprecatedAgentLeaves(): ReleaseExports {
  return Object.fromEntries(
    agentAdapterFiles.map((file) => [`./${file}`, esm(`deprecated/${file}`)] as const),
  );
}
