/** Shares the native signal owner between package and restricted container entries. */
import { BunRuntime } from "@effect/platform-bun";
import { Cause, Effect, Runtime } from "effect";
import type { Failure } from "relkit/diagnostics/failure";
import { outputForm, printFailure } from "relkit/diagnostics/failure-printer";
import { InspectionConnectionError } from "relkit/inspector-api/connection";
import { parseInspectorOptions, INSPECTOR_HELP } from "./options.js";
import { InspectorTool, InspectorToolLive } from "./tool.service.js";
import { requireInspectorContainer } from "./container-native.js";
import { inspectorFailure } from "./tool-failure.js";
import { inspectorContainerTeardown } from "./container-exit.js";

/**
 * Runs the tool until it is stopped, and prints why it ended otherwise.
 * @param container - Whether the container's entry started it, which checks its mounts first.
 */
export function runInspectorMain(container: boolean): void {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    console.log(INSPECTOR_HELP);
    return;
  }
  // runMain only interrupts on SIGINT/SIGTERM; a closed terminal (SIGHUP) would
  // otherwise kill the tool without joining its UI and history children.
  process.on("SIGHUP", () => process.kill(process.pid, "SIGTERM"));
  let status = 1;
  const teardown: Runtime.Teardown = (exit, onExit) =>
    (container ? inspectorContainerTeardown : Runtime.defaultTeardown)(exit, (code) =>
      onExit(code === 1 ? status : code),
    );
  BunRuntime.runMain(
    Effect.gen(function* () {
      const options = yield* Effect.try({
        try: () => parseInspectorOptions(process.argv.slice(2)),
        catch: (cause) =>
          new InspectionConnectionError({
            operation: "launch.invalid",
            cause: cause instanceof Error ? cause : new Error("Invalid launch options"),
          }),
      });
      if (container) yield* requireInspectorContainer(options);
      yield* InspectorTool.use((tool) => tool.run(options));
    }).pipe(
      Effect.provide(InspectorToolLive),
      Effect.tapCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.void
          : Effect.sync(() => {
              const { failure, exitCode } = inspectorFailure(cause);
              status = exitCode;
              write(failure);
            }),
      ),
    ),
    { disableErrorReporting: true, teardown },
  );
}

function write(failure: Failure): void {
  const form = outputForm(process.argv.slice(2), {
    stream: process.stderr,
    environment: process.env,
  });
  const { stream, lines } = printFailure(failure, form, "inspector");
  process[stream].write(`${lines.join("\n")}\n`);
}
