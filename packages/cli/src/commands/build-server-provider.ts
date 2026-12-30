/**
 * Emits the provider portion of an accepted server cohort.
 * This pure fragment acquires no resources; generated code delegates ownership
 * and expected runtime failures to the existing typed server host.
 */

import type { UnsupportedTaskOption } from "./task-option-warnings.js";
import { entryVariablesSource, type EntryVariables } from "./entry-variables.js";

/**
 * Emits provider acquisition.
 * @param unsupportedTaskOptions - Task limits the selected jobs backends do not enforce.
 * @param jobRoutingNote - The line naming the job service that takes jobs from Postgres, if any.
 * @param variables - The variables each entry reads, reported once providers start.
 * @param emailOutboxNote - The line saying development stores emails in the local outbox, if the
 *   application defines an email; printed only in development.
 * @param pushOutboxNote - The same line for pushes, printed while they are not sent.
 * @returns Source that starts the providers and logs one warning per unenforced task limit once
 *   the jobs workers have started.
 */
export function serverProviderSource(
  unsupportedTaskOptions: readonly UnsupportedTaskOption[] = [],
  jobRoutingNote?: string,
  variables: readonly EntryVariables[] = [],
  emailOutboxNote?: string,
  pushOutboxNote?: string,
): string {
  return `${entryVariablesSource(variables)}const unsupportedTaskOptions = ${JSON.stringify(unsupportedTaskOptions)};
const jobRoutingNote = ${JSON.stringify(jobRoutingNote ?? null)};
const emailOutboxNote = ${JSON.stringify(emailOutboxNote ?? null)};
const pushOutboxNote = ${JSON.stringify(pushOutboxNote ?? null)};
function reportUnsupportedTaskOptions() {
  reportEntryVariables();
  if (emailOutboxNote !== null && environment === "development") writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "info", component: "runtime.emails", message: emailOutboxNote, fields: { code: "RELKIT_EMAIL_LOCAL_OUTBOX" }, generationId, graphHash, source: "system" }));
  if (pushOutboxNote !== null && !pushesAreSent()) writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "info", component: "runtime.notifications", message: pushOutboxNote, fields: { code: "RELKIT_PUSH_LOCAL_OUTBOX" }, generationId, graphHash, source: "system" }));
  if (jobRoutingNote !== null) writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "info", component: "runtime.jobs", message: jobRoutingNote, fields: { code: "RELKIT_JOBS_SERVICE_SELECTED" }, generationId, graphHash, source: "job" }));
  for (const entry of unsupportedTaskOptions) writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "warn", component: "runtime.jobs", message: entry.message, fields: { code: "RELKIT_JOB_TASK_OPTION_UNSUPPORTED", task: entry.taskId, option: entry.option, backend: entry.backend, profile: entry.profile }, generationId, graphHash, source: "job" }));
}
const providerStartup = runtimeOwner.resource("provider", (signal) => environmentResolution.error === undefined && storeError === undefined
  ? createProviderRegistry({ generationId, graph: startedGraph(graph), runtimeIntegrationModules, bindingValues: storeValues, signal })
  : Promise.reject(environmentResolution.error ?? storeError), (value) => value.dispose(), async (value) => {
  // A missing email engine fails startup, not the first send.
  if (ensureEmailEngine !== undefined) await ensureEmailEngine();
  // A missing or other version of the PDF engine fails startup, not the first render.
  await ensurePdfs();
  resolveEmailEntries(value);
  resolvePushEntries(value);
  providerReadiness = value.readiness ?? [];
  if ((plan.channels ?? []).length > 0) setActiveRealtimeDispatcher(createHoldingDispatcher(createProviderRealtimeDispatcher({ applicationId: graph.appId, environment, generationId, publicFingerprint, provider: (profile) => provider(value, "realtime", profile) }), heldSendsInvocation));
  // An embedded handle starts no event consumers or job workers.
  if (relkitMode.embedded !== true) await materializeEvents({ plan, providerRegistry: value, engine: recordEventFailures({ invoke: invokeHttp }, backgroundFailureOptions) });
  nativeJobsRuntimes = await createNativeJobsRuntimes(value);
  if (relkitMode.embedded !== true) await startNativeJobWorker(nativeJobsRuntimes);
  if (relkitMode.embedded !== true) await startNotificationsWorker(value);
  if (relkitMode.embedded !== true) reportUnsupportedTaskOptions();
  await runtimeOwner.providerDelay();
  runtimeOwner.setReady("provider", true);
}, "application", false).catch(() => {
  // The runtime owner logged why; the server answers its health checks as not ready.
  return undefined;
});
void databaseStartup?.catch(() => {});
for (const [, startup] of otherDatabaseStartups) void startup.catch(() => {});
void authStartup?.catch(() => {});
`;
}
