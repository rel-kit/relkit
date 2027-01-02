/**
 * Emits the application portion of an accepted server cohort.
 * This pure fragment acquires no resources; generated code delegates ownership
 * and expected runtime failures to the existing typed server host.
 */

import type { ServerSourceEmission } from "./build-server.types.js";

/**
 * Emits this stage from the same complete compilation result as every neighbor.
 * @param input - Accepted graph/cohort and feature-selected emission fragments.
 * @returns Pure source text; no descriptors are reevaluated.
 */
export function serverApplicationSource(input: ServerSourceEmission): string {
  const { agentSource } = input;
  return `const jobsRuntimeModule = (plan.jobs ?? []).length === 0
  ? undefined
  : await import("relkit/jobs");
const createJobsControls = jobsRuntimeModule?.createJobsControls;
const createJobsRuntime = jobsRuntimeModule?.createJobsRuntime;
const reconcileNativeSchedules = jobsRuntimeModule?.reconcileNativeSchedules;
const runInJobsRuntime = jobsRuntimeModule?.runInJobsRuntime;
const submitJob = jobsRuntimeModule?.submitJob;
const realtimeRuntimeModule = (plan.channels ?? []).length === 0
  ? undefined
  : await import("relkit/host");
const createProviderRealtimeDispatcher = realtimeRuntimeModule?.createProviderRealtimeDispatcher;
const createHoldingDispatcher = realtimeRuntimeModule?.createHoldingDispatcher;
const setActiveRealtimeDispatcher = realtimeRuntimeModule?.setActiveRealtimeDispatcher;
const executableManifest = {
  ...runtimeManifest,
  functions: { ...runtimeManifest.functions },
  targets: { ...runtimeManifest.targets },
};
const application = runtimeManifest.application;
if (application === undefined) throw new Error("Runtime application metadata is unavailable.");
// The variables of imports join the application's declaration; a shared one stops startup.
const environmentResolution = resolveRuntimeEnvironment(withImportedEnv(application.env, [...Object.values(executableManifest.targets), ...Object.values(executableManifest.middleware)]), environment, sourceValues);
const values = environmentResolution.values;
// An import whose requirements the application's entries do not meet stops startup (design D10).
// Each import's entities join the database service it is bound to before any service opens (D13).
const importIssues = [
  ...boundImportIssues(Object.values(executableManifest.targets), (capability) => applicationEntriesOf(application, capability)),
  ...bindApplicationDatabases(importsAmong(Object.values(executableManifest.targets)), application, Object.fromEntries(databaseNodes.filter((node) => node.capability.opensFrom === "database" && runtimeManifest.services?.[node.id] !== undefined).map((node) => [node.id, runtimeManifest.services[node.id]]))),
];
if (importIssues.length > 0) throw issuesError(importIssues);
bindPushEntries(importsAmong(Object.values(executableManifest.targets)), application, { outbox: !pushesAreSent() });
// Development and production read the same store variables; an empty value counts as unset, and a
// missing one stops the providers and database services before they open anything.
const storeValues = Object.fromEntries(Object.entries(sourceValues).filter((entry) => typeof entry[1] === "string" && entry[1].trim() !== ""));
const storeError = storeEnvironmentError({
  // An entry nothing is sent through in development needs no variables.
  graph: startedGraph(graph),
  application,
  values: storeValues,
  databaseServices: databaseNodes.filter((node) => node.capability.opensFrom === "database").map((node) => ({ id: node.id, ...(typeof node.capability.connection === "string" ? { connection: node.capability.connection } : {}) })),
  development: process.env.RELKIT_GENERATION_TOKEN !== undefined,
});
const specializedInstrumentation = await Effect.runPromise(
  Effect.context().pipe(
    Effect.annotateLogs({ generationId, graphHash, source: "direct" }),
    Effect.provide(createLoggerLayer({
      component: "runtime.specialized",
      minimumLevel: process.env.RELKIT_DEV_LOGS === "1" ? "all" : "info",
      collector: telemetry,
      human: { write: (_line, record) => writeRuntimeLog(record) },
      json: false,
    })),
  ),
);
const databaseStartup = databaseNode === undefined ? undefined : runtimeOwner.resource("database", () => createDatabaseRegistration(databaseNode, runtimeManifest.services, values), (value) => value.close(), (value) => relkitMigrationsReady(value));
const otherDatabaseStartups = databaseNodes.filter((node) => node !== databaseNode).map((node) => [node.id, runtimeOwner.resource("database:" + node.id, () => createDatabaseRegistration(node, runtimeManifest.services, values), (value) => value.close())]);
const authStartup = authNode === undefined ? undefined : runtimeOwner.resource("auth", () => createBetterAuthRegistration(authNode, runtimeManifest.services, databaseStartup), () => {}, () => runtimeOwner.setReady("auth", true));
const authRequestStorage = new AsyncLocalStorage();
// The database sessions of the running invocation; nested calls in the same process join them.
const databaseSessionStorage = new AsyncLocalStorage();
// The causal token of the running HTTP request: replica positions in, new positions out (Labs).
const causalStorage = new AsyncLocalStorage();
const authRuntime = createAuthRegistration(authNode, authStartup);
${agentSource.startup}
const createContextResolver = (manifest) => createApplicationContextResolver({
  constants: manifest.constants,
  prompts: manifest.prompts,
  env: values,
});
// The handler table lets \`relkit dev\` swap handlers, constants and prompts in place; production never installs the hook.
// The plan checked this graph against its hash above, so the registry does not validate it again.
const handlerTable = createHandlerTable({
  registry: createFunctionRegistry({ graph, manifest: executableManifest, plan }),
  contextResolver: createContextResolver(runtimeManifest),
}, executableManifest);
const registry = handlerTable.registry;
if (environment !== "production" && process.env.RELKIT_DEV_RELOAD === "1") installDevelopmentReload({
  projectRoot: process.cwd(),
  serverDirectory: import.meta.dirname,
  table: handlerTable,
  runtimeManifest,
  createGeneration: (nextGraph, nextManifest) => {
    if (typeof bindAgents === "function") bindAgents(nextManifest);
    return {
      registry: createFunctionRegistry(nextGraph, nextManifest),
      contextResolver: createContextResolver(nextManifest),
    };
  },
});
let nativeJobsRuntimes = new Map();
const nativeJobWorkerRegistrations = new Set();
const nativeJobWorkerReadyHandles = new Set();
const nativeJobWorkerEndpoints = new Map();
`;
}
