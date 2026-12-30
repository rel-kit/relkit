/**
 * Emits the imports portion of an accepted server cohort.
 * This pure fragment acquires no resources; generated code delegates ownership
 * and expected runtime failures to the existing typed server host.
 */
import { RUNTIME_INTEGRATION_PLAN_FILE } from "relkit/contracts";
import { SERVER_BOOTSTRAP_SOURCE } from "./build-server-bootstrap.js";
import { SERVER_FAILURE_HELPER_SOURCE } from "./build-server-failure.js";
import { serverEngineImports } from "./build-server-engine-imports.js";
import { serverEmailsImport } from "./build-server-emails.js";
import { serverPdfsImport } from "./build-server-pdfs.js";
import type { ServerSourceEmission } from "./build-server.types.js";
import type { RuntimeAdapterName } from "relkit/runtime";

/**
 * Emits this stage from the same complete compilation result as every neighbor.
 * @param input - Accepted graph/cohort and feature-selected emission fragments.
 * @returns Pure source text; no descriptors are reevaluated.
 */
export function serverImportsSource(input: ServerSourceEmission): string {
  const { agentSource, options } = input;
  const { specializedImports, jobsManifestImport } = options;
  const httpImport = `import { createPreparedApp, createHttpAuthRuntime, createHttpSpanRuntime, instrumentHttpRequest, recordEscapedRequest, recordEventFailures, recordTaskFailures } from "relkit/runtime-hono/prepared";`;
  let planImport = `import { createRegistrationPlan } from "relkit/graph";`;
  if (input.configuration.httpApplication === "prepared") {
    planImport = `import { deepFreeze } from "relkit/contracts";`;
  }
  const engine = serverEngineImports(input.graph);
  return `import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Effect } from "effect";
import { ${engine.runtimeImports} } from "relkit/engine/server-runtime";
${agentSource.imports}
import { createApplicationContextResolver, createHandlerTable, installDevelopmentReload } from "relkit/host";
import { resolveEnv } from "relkit/config";
import { applicationEntriesOf, bindApplicationDatabases, boundImportIssues, importsAmong, withImportedEnv } from "relkit/services";
${specializedImports}
import { ${engine.imports} } from "relkit/engine";
${planImport}
let InspectorQueryError;
import { causeOf, codedFailure, failureOf, issuesFailure, systemFailure } from "relkit/diagnostics/failure";
import { currentExecutionContext, publicTrace } from "relkit/invocation";
import { namedCause } from "relkit/contracts/operation";
import { createObservabilityRuntime, createTelemetryExporterFanout } from "relkit/observability";
import { consoleHumanSink, createLoggerLayer, formatHumanLog, stdoutJsonSink, redactFailureDetail } from "relkit/runtime-effect";
${httpImport}
${runtimeImport(input.configuration.runtime ?? "bun")}
import runtimeIntegrationsPlan from "./${RUNTIME_INTEGRATION_PLAN_FILE}" with { type: "json" };
import { runtimeIntegrationModules } from "./runtime-integrations.ts";
${jobsManifestImport}
import { runtimeManifest } from "./runtime.manifest.ts";
${serverEmailsImport(input.graph)}
${serverPdfsImport(input.graph)}
${SERVER_BOOTSTRAP_SOURCE}
${SERVER_FAILURE_HELPER_SOURCE}
${engine.stubs}

`;
}

/**
 * Imports the selected runtime adapter, which serves HTTP and upgrades WebSockets.
 * @param runtime - Runtime the server is emitted for.
 * @returns Import and binding source for `relkitRuntime` and `upgradeWebSocket`.
 */
function runtimeImport(runtime: RuntimeAdapterName): string {
  const entryPoint =
    runtime === "node"
      ? `
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
// Node 22 has no import.meta.main; the entry point is the module the process was started with.
const relkitEntryPoint = process.argv[1] !== undefined && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;`
      : "\nconst relkitEntryPoint = import.meta.main;";
  return `import { ${runtime}Runtime as relkitRuntime } from "relkit/runtime/${runtime}";
const { upgradeWebSocket } = relkitRuntime;
// The SQLite dialect of this runtime loads only when a database service opens a sqlite() entry.
const loadSqliteDialect = () => import("relkit/runtime/${runtime}/sqlite");${entryPoint}`;
}
