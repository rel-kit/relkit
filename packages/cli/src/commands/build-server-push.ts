/**
 * Emits the pushes of the generated server (Labs): which entries it starts, and the worker that
 * delivers them. `relkit dev` keeps every push in the local outbox under `.relkit/state/push`, so
 * it starts no entry and asks for none of their variables unless it runs with `--send-push`, which
 * sets `RELKIT_SEND_PUSH=1`. Every other server builds each entry that a notification uses at
 * startup. The worker also removes old rows, so an application with an inbox alone has one too.
 */

/** Environment variable `relkit dev --send-push` sets for the server. */
export const SEND_PUSH_VARIABLE = "RELKIT_SEND_PUSH";

export const SERVER_PUSH_SOURCE = `
function pushesAreSent() {
  return environment !== "development" || process.env.${SEND_PUSH_VARIABLE} === "1";
}
// The graph the provider registry starts from, without the entries this server sends nothing through.
function startedGraph(graph) {
  const started = emailRegistryGraph(graph);
  if (pushesAreSent()) return started;
  const notifications = new Set(graph.nodes.filter((node) => node.kind === "notification").map((node) => node.id));
  return { ...started, edges: started.edges.filter((edge) => edge.kind !== "uses-provider-profile" || !notifications.has(edge.from)) };
}
// The keys of the push entries a notification uses. One that none uses is not started, as with
// every other entry.
function usedPushEntries() {
  const used = new Set(graph.edges.filter((edge) => edge.kind === "uses-provider-profile").map((edge) => edge.to));
  return graph.nodes.filter((node) => node.kind === "provider" && node.capability === "push" && used.has(node.id)).map((node) => node.profile);
}
// A push entry that cannot be built fails startup rather than the first push. One that signs who a
// browser belongs to does so for every process that answers requests, and says when it is turned off.
function resolvePushEntries(providerRegistry) {
  if (!pushesAreSent()) return;
  const entries = usedPushEntries();
  for (const entry of entries) provider(providerRegistry, "push", entry);
  const lines = bindPushIdentity?.({ descriptors: Object.values(executableManifest.targets), registry: providerRegistry, values: storeValues, entries }) ?? [];
  for (const message of lines) writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "warn", component: "runtime.notifications", message, fields: { code: "RELKIT_NOTIFICATION_IDENTITY" }, generationId, graphHash, source: "system" }));
}
async function openPushOutbox() {
  return (await import("relkit/providers-local")).createLocalPushOutbox({ root: process.cwd() + "/.relkit/state/push" });
}
async function notificationDatabases() {
  const databases = await activeDatabases();
  return { databases, ...(databaseNode === undefined ? {} : { database: databases[databaseNode.id] }) };
}
// What the Inspector reads of the notifications: the outbox of relkit dev, and the tables once the
// migrations have run.
async function inspectorPushOutbox() {
  return pushesAreSent() ? undefined : openPushOutbox();
}
async function inspectorNotificationDatabases() {
  return runtimeState().ready.database ? notificationDatabases() : undefined;
}
// Starts the worker of the notifications service, unless this process only answers requests. One
// pass lasts as long as the server; the host starts another when it fails, and waits for its calls
// at the stop.
async function startNotificationsWorker(providerRegistry) {
  if (createNotificationsWorker === undefined || (process.env.RELKIT_WORKER_ROLE ?? "worker") === "api") return;
  await runtimeOwner.worker("notifications-worker", async () => {
    // Until the migrations have run there is no table to read.
    if (!runtimeState().ready.database) return;
    const outbox = pushesAreSent() ? undefined : await openPushOutbox();
    const run = createNotificationsWorker({
      descriptors: Object.values(executableManifest.targets),
      databases: await notificationDatabases(),
      registry: providerRegistry,
      values: storeValues,
      entries: usedPushEntries(),
      ...(outbox === undefined ? {} : { outbox }),
      spans: spanRuntime,
      instrumentation: specializedInstrumentation,
      signal: shutdownController.signal,
      afterCommit: afterCommit,
    });
    await run?.();
  });
}
// Runs a hint of this process once the running invocation has committed, and leaves no record.
function afterCommit(hint) {
  const invocation = heldSendsInvocation();
  if (invocation === undefined) return hint();
  invocation.hold({ kind: "trigger", id: "", target: "", quiet: true, send: async () => hint() });
}
`;
