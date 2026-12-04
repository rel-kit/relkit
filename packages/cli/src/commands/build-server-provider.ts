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
 * @returns Source that starts the providers and logs one warning per unenforced task limit once
 *   the jobs workers have started.
 */
export function serverProviderSource(
  unsupportedTaskOptions: readonly UnsupportedTaskOption[] = [],
  jobRoutingNote?: string,
  variables: readonly EntryVariables[] = [],
): string {
  return `${entryVariablesSource(variables)}const unsupportedTaskOptions = ${JSON.stringify(unsupportedTaskOptions)};
const jobRoutingNote = ${JSON.stringify(jobRoutingNote ?? null)};
function reportUnsupportedTaskOptions() {
  reportEntryVariables();
  if (jobRoutingNote !== null) writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "info", component: "runtime.jobs", message: jobRoutingNote, fields: { code: "RELKIT_JOBS_SERVICE_SELECTED" }, generationId, graphHash, source: "job" }));
  for (const entry of unsupportedTaskOptions) writeRuntimeLog(telemetry.collect({ version: 2, signal: "log", timestamp: new Date().toISOString(), level: "warn", component: "runtime.jobs", message: entry.message, fields: { code: "RELKIT_JOB_TASK_OPTION_UNSUPPORTED", task: entry.taskId, option: entry.option, backend: entry.backend, profile: entry.profile }, generationId, graphHash, source: "job" }));
}
const providerStartup = runtimeOwner.resource("provider", (signal) => environmentResolution.error === undefined && storeError === undefined
  ? createProviderRegistry({ generationId, graph, runtimeIntegrationModules, bindingValues: storeValues, localBindingValues, infrastructureBindingValues, signal })
  : Promise.reject(environmentResolution.error ?? storeError), (value) => value.dispose(), async (value) => {
  if ((plan.channels ?? []).length > 0) setActiveRealtimeDispatcher(createProviderRealtimeDispatcher({ applicationId: graph.appId, environment, generationId, publicFingerprint, provider: (profile) => provider(value, "realtime", profile) }));
  // An embedded handle starts no event consumers or job workers.
  if (relkitMode.embedded !== true) await materializeEvents({ plan, providerRegistry: value, engine: { invoke: invokeHttp } });
  nativeJobsRuntimes = await createNativeJobsRuntimes(value);
  if (relkitMode.embedded !== true) await startNativeJobWorker(nativeJobsRuntimes);
  if (relkitMode.embedded !== true) reportUnsupportedTaskOptions();
  await runtimeOwner.providerDelay();
  runtimeOwner.setReady("provider", true);
}, "application", false).catch((error) => {
  return undefined;
});
void databaseStartup?.catch(() => {});
for (const [, startup] of otherDatabaseStartups) void startup.catch(() => {});
void authStartup?.catch(() => {});
`;
}
