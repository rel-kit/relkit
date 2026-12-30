/** Shows what a command is doing, on one line of the terminal that ends before any result. */
import { createProgressLine } from "create-relkit/progress-line";
import { Effect, MutableRef, Ref } from "effect";
import type { CliRuntime } from "./main-support.js";
import type { CliStatus, ScaffoldStatus } from "./cli-interaction.types.js";

/**
 * Identifies invocations that run until interrupted.
 * @param command - Declared command label.
 * @param args - Serialized invocation arguments; subcommands lead.
 * @returns True when the invocation owns the terminal until Ctrl+C.
 * @remarks Its own output would run into a progress line.
 */
function ownsTerminal(command: string, args: readonly string[]): boolean {
  if (["create", "add", "dev", "start", "inspector", "mcp"].includes(command)) return true;
  return command === "jobs" && args[0] === "runs" && args[1] === "watch";
}

/**
 * Creates the existing synchronous presentation facade.
 * @param runtime - Invocation presentation settings.
 * @param json - Whether output must remain machine-readable.
 * @param command - Declared command label.
 * @param args - Serialized invocation arguments.
 * @returns An idempotent native callback facade.
 * @remarks The Effect owner below closes this facade on interruption.
 */
export function createCliStatus(
  runtime: CliRuntime,
  json: boolean,
  command: string,
  args: readonly string[] = [],
): CliStatus {
  const enabled = !ownsTerminal(command, args);
  const status = createScaffoldStatus(runtime, json, enabled);
  return {
    start: () => status.start(`relkit ${command}`),
    message: status.message,
    finish: (ok) => status.finish(ok, `relkit ${command}`),
    clear: status.clear,
  };
}

/**
 * Owns the progress line of a finite command in the invocation scope.
 * @param runtime - Invocation presentation settings.
 * @param json - Machine-readable output selection.
 * @param command - Declared command label.
 * @param args - Serialized invocation arguments.
 * @returns A scoped status facade; a command that did not finish leaves the line as failed.
 */
export function createCliStatusEffect(
  runtime: CliRuntime,
  json: boolean,
  command: string,
  args: readonly string[] = [],
) {
  return Effect.acquireRelease(
    Effect.sync(() => createCliStatus(runtime, json, command, args)),
    (status) => Effect.sync(() => status.finish(false)),
  );
}

/**
 * Owns the progress line of one mutation through completion and rollback.
 * @param runtime - Invocation presentation settings.
 * @param json - Machine-readable output selection.
 * @returns A scoped progress facade; a failure removes the line, since the failure says the rest.
 */
export function createScaffoldStatusEffect(runtime: CliRuntime, json: boolean) {
  return Effect.acquireRelease(
    Effect.sync(() => createScaffoldStatus(runtime, json)),
    (status) => Effect.sync(() => status.clear()),
  );
}

/**
 * Keeps one progress line in invocation-local state.
 * @param runtime - Invocation presentation settings.
 * @param json - Machine-readable output selection.
 * @param allowed - Whether the selected command shows a progress line.
 * @returns A native callback facade with one explicit lifetime owner.
 * @remarks MutableRef is used only at the synchronous native callback boundary;
 * workflow decisions remain lazy Effects and each facade receives its own Ref.
 */
function createScaffoldStatus(runtime: CliRuntime, json: boolean, allowed = true): ScaffoldStatus {
  const enabled =
    allowed &&
    !json &&
    runtime.io === undefined &&
    !(runtime.ci ?? Boolean(process.env.CI)) &&
    (runtime.tty ?? process.stderr.isTTY) === true;
  const line = enabled ? createProgressLine() : undefined;
  const closed = Ref.makeUnsafe(false);
  const close = (end: () => void) => {
    MutableRef.set(closed.ref, true);
    end();
  };
  const start = (message: string) => {
    if (!MutableRef.get(closed.ref)) {
      line?.start(message);
    }
  };

  return {
    start,
    message: (message) => {
      start(message);
      line?.message(message);
    },
    finish: (ok, message) => close(() => (ok ? line?.stop(message) : line?.error(message))),
    clear: () => close(() => line?.clear()),
  };
}
