/** Describes resources a command could not release, for the end of its output. */
import { Cause } from "effect";
import { causeOf, createFailure, type Failure } from "relkit/diagnostics/failure";
import { canonicalJson } from "relkit/contracts";
import { failureJson, plainLines, type FailureJson } from "relkit/diagnostics/failure-printer";
import type { LogRecord } from "relkit/runtime-effect";
import { cliOriginalError } from "./cli-errors.js";
import type { CleanupIssue } from "./services/cleanup.types.js";

const CODE = "RELKIT_CLI_CLEANUP_FAILED";

/** A command that keeps failing to release a resource would fill the terminal. */
const MOST_ISSUES = 128;

/** Work that ended with an error `relkit dev` printed when it happened. */
const PRINTED = new Set([
  "dev.activation.worker",
  "dev.inspector.support",
  "dev.watch.native",
  "dev.watch.worker",
]);

/**
 * Leaves out what the command said already, so one failure is not printed again as a cleanup.
 * @param evidence - Settled cleanup ledger, including runtime disposal.
 * @returns What is still to say.
 */
export function unprintedIssues(evidence: readonly CleanupIssue[]): readonly CleanupIssue[] {
  return evidence.filter(({ operation }) => !PRINTED.has(operation));
}

/**
 * Builds the record of a cleanup that failed. It never replaces the outcome of the command.
 * @param evidence - Settled cleanup ledger, including runtime disposal.
 * @returns A warning with one cause per resource, secrets masked.
 */
export function cleanupFailure(evidence: readonly CleanupIssue[]): Failure {
  const issues = bounded(evidence);

  return createFailure({
    code: CODE,
    severity: "warning",
    message: `Cleanup failed after the command: ${issues.map(operationOf).join(", ")}.`,
    causes: issues.map((issue) => causeOf(cliOriginalError(Cause.squash(issue.cause)), CODE)),
  });
}

/**
 * Builds the log record `--json` writes to stderr, with the failure beside its older fields.
 * @param evidence - Settled cleanup ledger, including runtime disposal.
 * @returns A JSON-safe record.
 */
export function cleanupRecord(
  evidence: readonly CleanupIssue[],
): LogRecord & { readonly error: FailureJson } {
  const issues = bounded(evidence).map((issue) => ({
    operation: operationOf(issue),
    causes: [...new Set(issue.cause.reasons.map((reason) => reason._tag))],
  }));

  return {
    version: 2,
    signal: "log",
    component: "cli",
    timestamp: new Date().toISOString(),
    message: "CLI cleanup failed",
    level: "warn",
    fields: { code: CODE, count: evidence.length, issues },
    error: failureJson(cleanupFailure(evidence)),
  };
}

/**
 * Lays a cleanup failure out for a caller without an invocation of its own.
 * @param evidence - Settled cleanup ledger, including runtime disposal.
 * @param json - Whether the output is machine-readable.
 * @returns The lines, all for stderr.
 */
export function cleanupLines(evidence: readonly CleanupIssue[], json: boolean): readonly string[] {
  return json ? [canonicalJson(cleanupRecord(evidence))] : plainLines(cleanupFailure(evidence));
}

function bounded(evidence: readonly CleanupIssue[]): readonly CleanupIssue[] {
  return evidence.length <= MOST_ISSUES
    ? evidence
    : [evidence[0]!, ...evidence.slice(1 - MOST_ISSUES)];
}

/** Only labels RelKit declares are printed. */
function operationOf({ operation }: CleanupIssue): string {
  return /^[a-z][a-z0-9.-]{0,127}$/i.test(operation) ? operation : "cleanup.release";
}
