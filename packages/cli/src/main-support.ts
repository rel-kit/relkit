/** Presents CLI output, help and terminal failures while keeping command cancellation scoped to its invocation; optional scaffold loading has a separate lazy owner. */

import manifest from "../package.json" with { type: "json" };
import { findCliHelp, getCliHelpModel } from "./cli-help-model.js";
import { failSignal } from "./cli-failure.js";
import { SIGNAL_EXIT_CODES } from "./invocation-signals.js";

export type * from "./main-support-types.js";

/** Version of this installed CLI package. */
export const CLI_VERSION = manifest.version;
/** Stable command, usage and native-signal exit statuses. */
export const CLI_EXIT_CODES = Object.freeze({
  success: 0,
  failure: 1,
  usage: 2,
  sigint: SIGNAL_EXIT_CODES.SIGINT,
  sigterm: SIGNAL_EXIT_CODES.SIGTERM,
  sighup: SIGNAL_EXIT_CODES.SIGHUP,
});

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
export { errorMessage, fail, failSignal, failWith, toFailure } from "./cli-failure.js";
export { createReporter, errorLines } from "./cli-reporter.js";
export { loadCreateRelkit, loadCreateRelkitEffect, isGeneratorApi } from "./main-generator.js";
