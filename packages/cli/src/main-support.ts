/** Presents CLI output, help and terminal failures while keeping command cancellation scoped to its invocation; optional scaffold loading has a separate lazy owner. */

import { canonicalJson } from "relkit/contracts";
import { diagnosticCode, diagnosticDocsUrl } from "relkit/diagnostics/codes";
import type { CliFailure, CliIo, CliReporter } from "./main-support-types.js";
import manifest from "../package.json" with { type: "json" };
import { findCliHelp, getCliHelpModel } from "./cli-help-model.js";
import { CliFailureError, cliOriginalError } from "./cli-errors.js";

export type * from "./main-support-types.js";

/** Version of this installed CLI package. */
export const CLI_VERSION = manifest.version;
/** Stable command, usage and native-signal exit statuses. */
export const CLI_EXIT_CODES = Object.freeze({
  success: 0,
  failure: 1,
  usage: 2,
  sigint: 130,
  sigterm: 143,
  sighup: 129,
});

/**
 * Builds the existing result/error presentation policy.
 * @param json - Whether to serialize exactly one canonical result per call.
 * @param io - Caller-owned stdout/stderr sinks.
 * @returns A pure reporter preserving human and machine-readable contracts.
 */
export function createReporter(json: boolean, io: CliIo): CliReporter {
  return {
    output: (value, human) =>
      io.stdout(
        json
          ? canonicalJson(value)
          : (human ?? (typeof value === "string" ? value : canonicalJson(value))),
      ),
    error: (code, message) => {
      const value = { ok: false, error: { code, message } };
      if (json) io.stdout(canonicalJson(value));
      else for (const line of errorLines(code, message)) io.stderr(line);
    },
  };
}
/**
 * Formats a terminal failure as its code and message, then the next step and docs link.
 * @param code - Public failure code.
 * @param message - Public failure message.
 * @returns Lines to print; the docs line is left out when the message already links the page. A
 *   message that wraps another error's `next:` or `docs:` line keeps that one and gets no second.
 */
export function errorLines(code: string, message: string): string[] {
  const lines = [`${code}: ${message}`];
  if (!code.startsWith("RELKIT_")) return lines;
  const fix = diagnosticCode(code)?.fix;
  if (fix !== undefined && !/^ {2}next: /mu.test(message)) lines.push(`  next: ${fix}`);
  const docs = diagnosticDocsUrl(code);
  if (!message.includes(docs) && !/^ {2}docs: /mu.test(message)) lines.push(`  docs: ${docs}`);
  return lines;
}
/**
 * Projects public machine-readable help from pure command metadata.
 * @param version - Installed or explicitly injected version.
 * @param command - Optional command path.
 * @returns The unchanged help payload.
 */
export function helpPayload(
  version: string,
  command: string | readonly string[] | undefined,
): unknown {
  const path = typeof command === "string" ? [command] : (command ?? []);
  const selected = findCliHelp(path) ?? getCliHelpModel(version);
  return {
    name: "relkit",
    version,
    usage: path.length === 0 ? "relkit [--json] <command> [options]" : selected.usage,
    commands: selected.commands.map(({ name }) => name),
  };
}
/**
 * Formats the existing compact human help.
 * @param version - Installed or injected version.
 * @param command - Optional root command.
 * @returns Stable usage and command lines.
 */
export function helpText(version: string, command: string | undefined): string {
  const selected = findCliHelp(command ? [command] : []) ?? getCliHelpModel(version);
  const usage = command ? selected.usage : "relkit [--json] <command> [options]";
  const lines = [
    `relkit ${version}`,
    `Usage: ${usage}`,
    "",
    "Commands:",
    ...selected.commands.map(({ name }) => `  ${name}`),
    "",
    "Global options:",
    "  --json",
    "  --help",
    "  --version",
  ];
  return lines.join("\n");
}
/**
 * Installs native process cancellation for one invocation owner.
 * @param controller - Invocation-owned controller.
 * @returns The removal callback, called in the public edge's finally block.
 */
export function installSignals(controller: AbortController): () => void {
  const handlers = [
    ["SIGINT", () => controller.abort(failSignal("SIGINT"))],
    ["SIGTERM", () => controller.abort(failSignal("SIGTERM"))],
    ["SIGHUP", () => controller.abort(failSignal("SIGHUP"))],
  ] as const;
  for (const [signal, handler] of handlers) process.on(signal, handler);
  return () => {
    for (const [signal, handler] of handlers) process.removeListener(signal, handler);
  };
}
/**
 * Preserves signal-specific public cancellation codes.
 * @param signal - Received native signal.
 * @returns The established interruption failure.
 */
export function failSignal(signal: "SIGINT" | "SIGTERM" | "SIGHUP"): CliFailure {
  const exitCode = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 }[signal];
  return fail("RELKIT_INTERRUPTED", `Received ${signal}.`, exitCode, signal);
}
/**
 * Constructs the typed product failure while retaining public code/exit fields.
 * @param code - Existing product or usage code.
 * @param message - Existing public diagnostic.
 * @param exitCode - Existing exit status, defaulting to failure.
 * @param signal - Optional native signal.
 * @returns An Error-compatible tagged failure.
 */
export function fail(
  code: string,
  message: string,
  exitCode = 1,
  signal?: "SIGINT" | "SIGTERM" | "SIGHUP",
): CliFailureError {
  return new CliFailureError({
    code,
    message,
    exitCode,
    ...(signal === undefined ? {} : { signal }),
  });
}
/**
 * Applies the terminal invocation error policy after owned cleanup completes.
 * @param error - Original failure or cause restored at the compatibility edge.
 * @param signal - Invocation cancellation, which retains precedence.
 * @returns Existing public failure fields without exposing cause payloads.
 */
export function toFailure(error: unknown, signal: AbortSignal): CliFailure {
  error = cliOriginalError(error);
  if (signal.aborted)
    return isFailure(signal.reason)
      ? signal.reason
      : fail("RELKIT_INTERRUPTED", "Operation interrupted.", 130);
  if (isFailure(error)) return error;
  // Only RelKit codes are public; a native code such as ENOENT stays in the message.
  if (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code.startsWith("RELKIT_")
  )
    return fail(error.code, error.message);
  return fail("RELKIT_INTERNAL_ERROR", errorMessage(error));
}
/**
 * Formats an existing terminal diagnostic without changing Error identity.
 * @param error - Error or other thrown value.
 * @returns Existing message or native string representation.
 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
/**
 * Narrows public error fields without trusting a tagged string or casting authority.
 * @param value - Terminal thrown value or cancellation reason.
 * @returns Whether the existing failure contract is satisfied.
 */
function isFailure(value: unknown): value is CliFailure {
  return (
    value instanceof Error &&
    "code" in value &&
    typeof value.code === "string" &&
    "exitCode" in value &&
    typeof value.exitCode === "number" &&
    (!("signal" in value) ||
      value.signal === undefined ||
      value.signal === "SIGINT" ||
      value.signal === "SIGTERM" ||
      value.signal === "SIGHUP")
  );
}

export { loadCreateRelkit, loadCreateRelkitEffect, isGeneratorApi } from "./main-generator.js";
