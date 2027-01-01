/** Lists every `RELKIT_*` code with its title, cause, next step and docs page. */
import type { DiagnosticCodeEntry } from "./codes.types.js";
import { agentAdapterCodes } from "./agent-adapters.js";
import { agentCodes } from "./agents.js";
import { appConfigCodes } from "./app-config.js";
import { authCodes } from "./auth.js";
import { backgroundCodes } from "./background.js";
import { bunCodes } from "./bun.js";
import { checkRuleCodes } from "./check-rules.js";
import { cliCodes } from "./cli.js";
import { cliInvocationCodes } from "./cli-invocation.js";
import { createStepCodes } from "./create-steps.js";
import { deprecatedCodes } from "./deprecated.js";
import { dependencyCodes } from "./dependencies.js";
import { devCodes } from "./dev.js";
import { dockerCodes } from "./docker.js";
import { handleCodes } from "./handle.js";
import { compilerCodes } from "./compiler.js";
import { databaseCodes } from "./database.js";
import { durableBackendCodes } from "./durable-backend.js";
import { emailCodes } from "./emails.js";
import { exportedServiceCodes } from "./exported-services.js";
import { serviceRegistryCodes } from "./service-registry.js";
import { pdfCodes } from "./pdfs.js";
import { inspectorCodes } from "./inspector.js";
import { jobsCodes } from "./jobs.js";
import { launcherCodes } from "./launcher.js";
import { mcpCodes } from "./mcp.js";
import { middlewareCodes } from "./middleware.js";
import { migrateCodes } from "./migrate.js";
import { notificationCodes } from "./notifications.js";
import { observabilityCodes } from "./observability.js";
import { renameCodes } from "./rename.js";
import { requestCodes } from "./request.js";
import { runtimeCodes } from "./runtime.js";
import { startCodes } from "./start.js";
import { systemCodes } from "./system.js";
import { templateCodes } from "./templates.js";

export type { DiagnosticCodeEntry } from "./codes.types.js";
export type { DeprecatedCode } from "./deprecated.js";

/** Base URL of the public docs site. */
export const DOCS_ORIGIN = "https://relkit.dev" as const;

/** Every documented code, sorted by code. */
export const DIAGNOSTIC_CODES: readonly DiagnosticCodeEntry[] = Object.freeze(
  [
    ...backgroundCodes,
    ...bunCodes,
    ...cliCodes,
    ...cliInvocationCodes,
    ...createStepCodes,
    ...launcherCodes,
    ...compilerCodes,
    ...middlewareCodes,
    ...appConfigCodes,
    ...checkRuleCodes,
    ...dependencyCodes,
    ...authCodes,
    ...requestCodes,
    ...runtimeCodes,
    ...handleCodes,
    ...jobsCodes,
    ...durableBackendCodes,
    ...databaseCodes,
    ...devCodes,
    ...dockerCodes,
    ...inspectorCodes,
    ...mcpCodes,
    ...migrateCodes,
    ...observabilityCodes,
    ...renameCodes,
    ...startCodes,
    ...systemCodes,
    ...templateCodes,
    ...emailCodes,
    ...notificationCodes,
    ...exportedServiceCodes,
    ...serviceRegistryCodes,
    ...pdfCodes,
    ...agentAdapterCodes,
    ...agentCodes,
    ...deprecatedCodes,
  ].sort((left, right) => left.code.localeCompare(right.code)),
);

/** `RELKIT_*` names that are not diagnostic codes: environment variables and the definition marker. */
export const RELKIT_NON_CODE_NAMES: ReadonlySet<string> = new Set([
  "RELKIT_ALLOWED_ORIGINS",
  "RELKIT_APPLICATION_ID",
  "RELKIT_BUN_HANDOFF",
  "RELKIT_CAUSAL_SECRET",
  "RELKIT_CAUSAL_SECRET_PREVIOUS",
  "RELKIT_CHECK_STAGE",
  "RELKIT_CLIENT_PULL_TOKEN",
  "RELKIT_DEFERRED_INTEGRITY_HASH",
  "RELKIT_DEPRECATED_",
  "RELKIT_DESCRIPTOR",
  "RELKIT_DEV_LOGS",
  "RELKIT_DRAIN_TIMEOUT_MS",
  "RELKIT_ENV",
  "RELKIT_GENERATION_ID",
  "RELKIT_GENERATION_TOKEN",
  "RELKIT_HOSTNAME",
  "RELKIT_INSPECTOR_PORT",
  "RELKIT_INSPECTOR_SESSION_TOKEN",
  "RELKIT_INTERNAL_ENDPOINT_TOKEN",
  "RELKIT_JOBS_CURSOR_SECRET",
  "RELKIT_KEEP_TEST_STATE",
  "RELKIT_OBSERVABILITY_ROOT",
  "RELKIT_PROVIDER_READY_DELAY_MS",
  "RELKIT_PUBLIC_ROOT",
  "RELKIT_SEND_EMAILS",
  "RELKIT_SEND_PUSH",
  "RELKIT_SOURCE_TOKEN",
  "RELKIT_TELEMETRY_FLUSH_TIMEOUT_MS",
  "RELKIT_TELEMETRY_TOKEN",
  "RELKIT_TELEMETRY_URL",
  "RELKIT_TEST_SERVER_URL",
  "RELKIT_TIMINGS_ORIGIN",
  "RELKIT_WORKER_ROLE",
]);

const byCode = new Map(DIAGNOSTIC_CODES.map((entry) => [entry.code, entry]));

/**
 * Finds a code's catalog entry.
 * @param code - Code as emitted.
 * @returns The entry, or undefined for an unknown code.
 * @example diagnosticCode("RELKIT_SCHEMA_UNAVAILABLE")?.fix;
 */
export function diagnosticCode(code: string): DiagnosticCodeEntry | undefined {
  return byCode.get(code as DiagnosticCodeEntry["code"]);
}

/**
 * Returns the site path of a code's docs page.
 * @param code - Code as emitted.
 * @returns The hand-written page when the entry names one, otherwise the generated page.
 * @example diagnosticDocsPath("RELKIT_SCHEMA_UNAVAILABLE"); // "/docs/errors/relkit-schema-unavailable"
 */
export function diagnosticDocsPath(code: string): string {
  return diagnosticCode(code)?.page ?? `/docs/errors/${diagnosticSlug(code)}`;
}

/**
 * Returns the absolute docs URL for a code.
 * @param code - Code as emitted.
 * @returns A relkit.dev URL.
 * @example diagnosticDocsUrl("RELKIT_SCHEMA_UNAVAILABLE");
 */
export function diagnosticDocsUrl(code: string): string {
  return `${DOCS_ORIGIN}${diagnosticDocsPath(code)}`;
}

/**
 * Converts a code to its generated page slug.
 * @param code - Code as emitted.
 * @returns Lowercase kebab-case slug.
 * @example diagnosticSlug("RELKIT_SCHEMA_UNAVAILABLE"); // "relkit-schema-unavailable"
 */
export function diagnosticSlug(code: string): string {
  return code.toLowerCase().replaceAll("_", "-");
}
