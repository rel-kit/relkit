/**
 * Converts project evaluation/configuration failures into safe compiler diagnostics.
 * The check service supplies source reads; this module preserves cancellation,
 * source locations and actionable current application configuration examples.
 */
import { canonicalJson, RELKIT_DESCRIPTOR } from "relkit/contracts";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { failureOf, systemFailure, type Failure } from "relkit/diagnostics/failure";
import { ConfigValidationError, type GeneratedOutputs } from "../compiler/index.js";
import { Effect } from "effect";
import { relative } from "node:path";
import { cliPromise } from "../cli-errors.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import { CliFileSystem, fileSystemLayer } from "../services/filesystem.service.js";
import { bunRuntimeFailures } from "./check-runtime-imports.js";
import { buildErrorDiagnostic, rootCauseKey } from "./check-build-errors.js";
import { missingDatabaseDriver } from "../compiler/discovery/removed-packages.js";
import { recordOf } from "../cli-failure.js";
import { failureDiagnostic, failurePlace, loadFailure } from "./check-failure-code.js";
import { portableRecord } from "./check-redaction.js";
import { outputCause } from "./check-output-cause.js";

/** Projects evaluator evidence into compiler diagnostics with source locations.
 * @param failures - Complete evaluator evidence.
 * @param sources - Application files, used to locate the import behind a Bun-only module.
 * @returns Compiler diagnostics preserving optional source locations and existing message projection.
 */
export function evaluatorDiagnostics(
  failures: readonly {
    readonly code: string;
    readonly message: string;
    readonly failure?: Failure;
    readonly module?: string;
    readonly stack?: string;
    readonly exitCode?: number;
    readonly stdout?: string;
    readonly stderr?: string;
    readonly buildErrors?: readonly {
      readonly file: string;
      readonly line: number;
      readonly column: number;
      readonly message: string;
    }[];
  }[],
  sources: readonly { readonly fileName: string; readonly text: string }[] = [],
): readonly Diagnostic[] {
  const causes = rootCauses(failures);
  const runtimeFailures = bunRuntimeFailures(causes, sources);
  return causes.flatMap((failure, index) => {
    const runtimeFailure = runtimeFailures[index];
    if (runtimeFailure === "covered") return [];
    return [
      runtimeFailure ??
        buildErrorDiagnostic(failure) ??
        createDiagnostic({
          ...loadFailure(failure),
          ...outputCause(failure),
          ...(failure.module === undefined ? {} : { file: failure.module, line: 1, column: 1 }),
        }),
    ];
  });
}

/**
 * Keeps one failure per distinct message (and parse error location). A file that imports a failing
 * file fails with the same error, so the failure kept is the file the message or stack names, else
 * the first one.
 * @param failures - Evaluator failures in evaluation order.
 * @returns The failures that are root causes, in their original order.
 */
function rootCauses<
  Failure extends Parameters<typeof rootCauseKey>[0] & {
    readonly module?: string;
    readonly stack?: string;
  },
>(failures: readonly Failure[]): readonly Failure[] {
  const groups = new Map<string, Failure[]>();
  for (const failure of failures)
    groups.set(rootCauseKey(failure), [...(groups.get(rootCauseKey(failure)) ?? []), failure]);
  const named = (group: readonly Failure[], text: (failure: Failure) => string | undefined) =>
    group.find(
      (failure) => failure.module !== undefined && text(failure)?.includes(failure.module),
    );
  return failures.filter((failure) => {
    const group = groups.get(rootCauseKey(failure))!;
    const kept =
      named(group, (entry) => entry.message) ?? named(group, (entry) => entry.stack) ?? group[0];
    return kept === failure;
  });
}

/** Projects warnings the application reported while it was imported, such as a deprecation.
 * @param warnings - Evaluator warnings, absent when there were none.
 * @returns Warning diagnostics located at the importing module; they do not fail the check.
 */
export function evaluatorWarningDiagnostics(
  warnings: readonly {
    readonly code: string;
    readonly message: string;
    readonly module: string;
  }[] = [],
): readonly Diagnostic[] {
  return warnings.map((warning) =>
    createDiagnostic({
      code: warning.code,
      severity: "warning",
      message: safeMessage(warning.message),
      file: warning.module,
      line: 1,
      column: 1,
    }),
  );
}

/** Constructs the declaration descriptor used by convention evaluation.
 * @param kind - Compiler convention kind.
 * @param id - Accepted declaration identity.
 * @returns The existing synthetic descriptor for convention evaluation.
 */
export function conventionDescriptor(kind: string, id: string): object {
  return { [RELKIT_DESCRIPTOR]: true, kind, id, ref: { kind, id } };
}

/** Preserves the original cancellation reason at the synchronous compatibility edge.
 * @param signal - Optional existing public cancellation.
 * @returns No value while active.
 * @throws The original abort reason at this retained synchronous edge.
 */
export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw signal.reason ?? new Error("Check was aborted.");
}

/** Checks project containment at path segment boundaries.
 * @param root - Normalized project root.
 * @param target - Normalized source path.
 * @returns Whether the path is root-contained at a segment boundary.
 */
export function isInside(root: string, target: string): boolean {
  return target === root || target.startsWith(root.endsWith("/") ? root : `${root}/`);
}

/** Redacts project paths from an expected failure's diagnostic text.
 * @typeParam Failure - Original failure retained until safe message projection.
 * @param error - Expected native/configuration failure.
 * @param projectRoot - Optional authored path to redact.
 * @returns Existing portable public diagnostic text.
 */
export function safeMessage<Failure>(error: Failure, projectRoot?: string): string {
  const thrown = error instanceof Error ? error.message : String(error);
  // The check adds this query to the import of the config, so a changed file is read again.
  const message = thrown.replaceAll(/\?relkit_check=[\w%-]+/gu, "");
  return projectRoot === undefined ? message : message.replaceAll(projectRoot, "<project>");
}

/** Constructs the complete empty artifact cohort for an unsuccessful check.
 * @param diagnostics - Accepted unsuccessful check evidence.
 * @returns The complete empty artifact cohort with canonical diagnostic bytes.
 */
export function emptyCheckOutputs(diagnostics: readonly Diagnostic[]): GeneratedOutputs {
  return {
    graph: "",
    manifest: "",
    runtimeActivation: "",
    runtimeIntegrations: "",
    runtimeIntegrationImports: "",
    diagnostics: `${canonicalJson(diagnostics)}\n`,
    openapi: "",
    client: "",
    contract: "",
    clientContract: "",
    clientRegistry: "",
    clientManifest: "",
  };
}

/**
 * Locates expected configuration issues without recovering defects or interruption.
 * @typeParam Failure - Original failure at the diagnostic boundary.
 * @param error - Expected native or configuration failure.
 * @param projectRoot - Authored project root used for portable messages.
 * @param configPath - Configuration source path.
 * @returns Lazy diagnostics requiring only filesystem reads.
 */
export const checkFailureDiagnosticsEffect = Effect.fn("Project.failureDiagnostics")(
  function* <Failure>(error: Failure, projectRoot: string, configPath: string) {
    if (!(error instanceof ConfigValidationError)) {
      const message = safeMessage(error, projectRoot);
      const driver = missingDatabaseDriver(message);
      if (driver !== undefined)
        return [
          createDiagnostic({
            code: "RELKIT_DB_DEPENDENCY",
            severity: "error",
            message: `relkit.config.ts declares a database entry of ${driver}, which is not installed.`,
            suggestion: `Add ${driver} to the application's dependencies.`,
            causes: [portableRecord(recordOf(error, "RELKIT_CHECK_FAILED"), projectRoot)],
          }),
        ];
      const own = failureOf(error);
      const system = systemFailure(error);
      return [
        failureDiagnostic(
          message,
          own && portableRecord(own, projectRoot),
          system && portableRecord(system, projectRoot),
          failurePlace(error, projectRoot),
        ),
      ];
    }
    const files = yield* CliFileSystem;
    const { configLocation } = yield* cliPromise(
      "project.locateConfig",
      () => import("./config-location.js"),
    ).pipe(Effect.orDie);
    const source = yield* files
      .readText(configPath)
      .pipe(Effect.catchTag("CliAdapterError", () => Effect.succeed("")));
    const file = relative(projectRoot, configPath).replaceAll("\\", "/");
    return error.issues.map((issue) => {
      return createDiagnostic({
        code: issue.code,
        severity: "error",
        message: issue.message,
        file,
        ...configLocation(source, issue.path),
      });
    });
  },
  (effect, _error, _projectRoot: string, _configPath: string) =>
    observeCli("project.failureDiagnostics", effect),
);

/**
 * Reports expected configuration failures at the public Promise edge.
 * @typeParam Failure - Original configuration or adapter failure.
 * @param error - Expected configuration or adapter failure.
 * @param projectRoot - Authored project root.
 * @param configPath - Configuration source path.
 * @returns Portable diagnostics after the source-read scope closes.
 */
export function checkFailureDiagnostics<Failure>(
  error: Failure,
  projectRoot: string,
  configPath: string,
): Promise<readonly Diagnostic[]> {
  return runCliEffect(
    checkFailureDiagnosticsEffect(error, projectRoot, configPath),
    fileSystemLayer,
  );
}
