/**
 * Lists published entry points that only RelKit's own packages import. They replace the former
 * `internal/*` subpaths: the CLI, the Inspector and integrations share code through them, but they
 * are not supported application imports, so documentation and maturity checks skip them.
 */

/**
 * The files behind the per-file agent paths `relkit/agents/adapter` replaces (design D20). Each path
 * `relkit/agents/<file>` still resolves, to the shim `dist/agents/deprecated/<file>.js`, which
 * re-exports the same values. `release-package-leaves.ts` builds their export entries from this list.
 */
export const agentAdapterFiles: readonly string[] = [
  "agent-client",
  "agent-telemetry",
  "agent-validation",
  "agent-validation-schema",
  "agent-validation-value",
  "approval",
  "capture-policy",
  "client-contract-schema.types",
  "define-agent-error",
  "define-agent-limits",
  "define-agent-support",
  "generated-function",
  "model-selection",
  "observability",
  "runtime-events",
  "state.types",
];

/** The per-file agent paths, as import specifiers. */
const adapterPaths = agentAdapterFiles.map((file) => `relkit/agents/${file}`);

/** First-party-only paths that nothing imports; they keep working and none is removed. */
const unusedFirstPartyPaths = [
  "relkit/agents/capture",
  "relkit/agents/state-control-requests.types",
  "relkit/agents/state-provider.types",
  "relkit/agents/state-receipts.types",
  "relkit/agents/state-thread-requests.types",
  "relkit/agents/thread-transition",
  "relkit/config/resolution",
  "relkit/functions/descriptor-factory",
];

/** Other published paths that nothing imports; they keep working and none is removed. */
const unusedPublicPaths = ["relkit/observability/local", "relkit/observability/local/queue"];

/** Import specifiers of first-party-only entry points. */
export const firstPartyExports: ReadonlySet<string> = new Set([
  "@relkit/cli/tooling",
  "@relkit/testing/fakes",
  "@relkit/testing/jobs-utils",
  "@relkit/testing/runtime-clock",
  "@relkit/testing/testing-owner",
  "@relkit/testing/work-ownership",
  "create-relkit/add-transaction-files",
  "create-relkit/add-types",
  "create-relkit/build-catalog",
  "create-relkit/generate",
  "create-relkit/generate-process",
  "create-relkit/generator-cleanup",
  "create-relkit/generator-errors",
  "create-relkit/generator-filesystem",
  "create-relkit/generator-filesystem.types",
  "create-relkit/generator-paths",
  "create-relkit/generator-process",
  "create-relkit/generator-process.types",
  "create-relkit/generator-prompt",
  "create-relkit/generator-runtime",
  "create-relkit/options",
  "create-relkit/package-manager",
  "create-relkit/progress-line",
  "create-relkit/project-manifest.schemas",
  "create-relkit/prompt-driver",
  "create-relkit/prompt-driver.types",
  "create-relkit/scaffold-catalog",
  "create-relkit/scaffold-catalog.types",
  "create-relkit/validate-paths",
  "relkit/app",
  "relkit/agents/adapter",
  "relkit/engine/server-runtime",
  "relkit/host",
  "relkit/observability/query",
  "relkit/provider/dependencies",
  "relkit/runtime-hono/prepared",
  ...adapterPaths,
  ...unusedFirstPartyPaths,
]);

/**
 * Deprecated export paths, each with the path to import instead, or `undefined` when none is
 * needed. They still resolve to the same values. The API inventory marks them.
 */
export const deprecatedExports: ReadonlyMap<string, string | undefined> = new Map([
  ...adapterPaths.map((path) => [path, "relkit/agents/adapter"] as const),
  ...[...unusedFirstPartyPaths, ...unusedPublicPaths].map((path) => [path, undefined] as const),
]);
