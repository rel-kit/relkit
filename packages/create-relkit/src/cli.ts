#!/usr/bin/env node
/** Builds the creator command presentation and signal scope around pure project creation, returning JSON or terminal results after owned work settles. */

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Effect, Logger, References } from "effect";
import { generateProjectEffect, projectGenerationLive } from "./generate.js";
import { formatGenerateResult } from "./generate-output.js";
import { resolveCreateOptionsDetailsEffect } from "./create-resolver.js";
import { createClackPromptDriver } from "./prompt-driver.js";
import { generatorPromptLayer } from "./generator-prompt.js";
import { runGeneratorPromise } from "./generator-runtime.js";
import { generationError } from "./generate-process.js";
import { GenerateProjectError } from "./generate-types.js";
import { stageCleanupFor } from "./generate-stage-cleanup.js";
import { transferCleanupFailures } from "./generator-cleanup.js";
import { outputForm, type OutputForm } from "relkit/diagnostics/failure-printer";
import { reportCreationFailure } from "./create-failure.js";
import { createProgressLine } from "./progress-line.js";
import { formatCreateHelp, formatCreateWarning } from "./create-help.js";

/** How long the cleanup after an uncaught error may take. */
const CLEANUP_LIMIT_MS = 10_000;

/** Every stop ends the run after its cleanup, with the status of the signal. */
const STOP_EXIT_CODES = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const;

/**
 * Runs the executable presentation boundary with invocation-owned signal listeners.
 * @param args - Literal command arguments, excluding the runtime and script paths.
 * @returns Completion after generation scopes and presentation cleanup have settled.
 * @remarks The library barrel has no executable side effects. Generation owns final consent.
 */
export async function main(args: readonly string[]): Promise<void> {
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(formatCreateHelp());
    return;
  }
  const form = outputForm(args, { stream: process.stderr, environment: process.env });
  const { json } = form;
  const interactive = !json && !process.env.CI && process.stdin.isTTY === true;
  const prompt = createClackPromptDriver("RELKIT_CREATE_CANCELLED");
  const progress = interactive ? createProgressLine() : undefined;
  const controller = new AbortController();
  const onProgress = (message: string): void => {
    if (message.startsWith("Creating a new RelKit app")) {
      return;
    }

    progress?.start(message);
    progress?.message(message);
  };
  const program = creationProgram({ args, form, interactive, prompt, controller, onProgress });
  try {
    const result = await runGeneratorPromise(program, controller.signal);
    progress?.stop("Project created.");
    process.stdout.write(`${json ? JSON.stringify(result) : formatGenerateResult(result)}\n`);
  } catch (error) {
    progress?.clear();
    const owner = controller.signal.aborted ? controller.signal : error;
    const failure = transferCleanupFailures(
      owner,
      generationError(
        controller.signal.aborted ? controller.signal.reason : error,
        "RELKIT_CREATE_FAILED",
        stageCleanupFor(owner),
      ),
    );
    reportCreationFailure(failure, form);
    process.exitCode = failure.exitCode;
  }
}

// Node before 22.18 has no `import.meta.main`; compare the entry script with this module instead.
const entry = process.argv[1];
if (
  import.meta.main ??
  (entry !== undefined && realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url)))
)
  await main(process.argv.slice(2));

function acquireCreationSignals(controller: AbortController) {
  return Effect.acquireRelease(
    Effect.sync(() => {
      const handlers = Object.entries(STOP_EXIT_CODES).map(([signal, exitCode]) => {
        const handler = (): void =>
          controller.abort(
            new GenerateProjectError(
              "RELKIT_INTERRUPTED",
              `Received ${signal}.`,
              undefined,
              exitCode,
            ),
          );
        process.on(signal, handler);

        return () => process.off(signal, handler);
      });

      const uncaught = (error: unknown): void => {
        controller.abort(error);
        setTimeout(() => process.exit(1), CLEANUP_LIMIT_MS).unref();
      };
      process.on("uncaughtException", uncaught);
      process.on("unhandledRejection", uncaught);

      return () => {
        handlers.forEach((remove) => remove());
        process.off("uncaughtException", uncaught);
        process.off("unhandledRejection", uncaught);
      };
    }),
    (release) => Effect.sync(release),
  );
}

interface CreationInvocation {
  readonly args: readonly string[];
  readonly form: OutputForm;
  readonly interactive: boolean;
  readonly prompt: ReturnType<typeof createClackPromptDriver>;
  readonly controller: AbortController;
  readonly onProgress: (message: string) => void;
}

function creationProgram(invocation: CreationInvocation) {
  const { args, form, interactive, prompt, controller, onProgress } = invocation;
  // Cleanup failures print from their record, after the failure they followed.
  const logging = Logger.layer([]);

  return Effect.scoped(
    Effect.gen(function* () {
      yield* acquireCreationSignals(controller);
      if (interactive) prompt.intro("Create a RelKit app");
      const resolved = yield* resolveCreateOptionsDetailsEffect(args, {
        json: form.json,
        interactive,
      });
      for (const warning of resolved.warnings) {
        process.stderr.write(formatCreateWarning(warning, form));
      }
      return yield* generateProjectEffect(resolved.options, {
        interactive,
        signal: controller.signal,
        onProgress,
      });
    }),
  ).pipe(
    Effect.provide(projectGenerationLive),
    Effect.provide(generatorPromptLayer(prompt)),
    Effect.provide(logging),
    Effect.provideService(References.MinimumLogLevel, "Warn"),
  );
}
