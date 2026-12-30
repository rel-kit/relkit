import { thrownOf } from "../cli-cause-evidence.js";
import { recordOf } from "../cli-failure.js";
import { failureJson } from "relkit/diagnostics/failure-printer";
import { Cause, Effect } from "effect";
import { CLI_EXIT_CODES, type CliCommandContext } from "../main-support.js";
import { cliOriginalError } from "../cli-errors.js";
import { observeCli, runCliEffect } from "../cli-runtime.js";
import {
  DoctorCommandError,
  formatDoctor,
  parseDoctorArgs,
  type DoctorOptions,
  type DoctorResult,
} from "./doctor-support.js";
import { doctorLiveLayer, doctorProjectEffect } from "./doctor-project.service.js";
export * from "./doctor-support.js";
export {
  CliDoctor,
  doctorLive,
  doctorLiveLayer,
  doctorProjectEffect,
} from "./doctor-project.service.js";

/**
 * Runs ordered prerequisites inside the provided doctor's lifetime.
 * @param args - Literal flags.
 * @param context - Existing result/error reporter.
 * @param options - Explicit native check policy.
 * @returns Lazy command status requiring CliDoctor; interruption remains interruption.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * await Effect.runPromise(runDoctorEffect(["--no-ports"], context).pipe(Effect.provide(doctorLiveLayer())));
 * ```
 */
export const runDoctorEffect = Effect.fn("Doctor.command")(
  function* (
    args: readonly string[],
    context: Pick<CliCommandContext, "json" | "reporter" | "form">,
    options: DoctorOptions = {},
  ) {
    const parsed = yield* Effect.try({
      try: () => parseDoctorArgs(args),
      catch: (error) => error,
    }).pipe(
      Effect.catch((error) =>
        error instanceof DoctorCommandError ? Effect.fail(error) : Effect.die(error),
      ),
    );
    const result = yield* doctorProjectEffect({ ...options, ...parsed });
    context.reporter.output(resultJson(result), formatDoctor(result, context.form));
    return result.ok ? CLI_EXIT_CODES.success : CLI_EXIT_CODES.failure;
  },
  (
    effect,
    _args: readonly string[],
    context: Pick<CliCommandContext, "json" | "reporter" | "form">,
    _options: DoctorOptions = {},
  ) =>
    observeCli("doctor.command", effect).pipe(
      Effect.catchCause((cause) => {
        if (Cause.hasInterrupts(cause)) return Effect.failCause(cause);
        return Effect.sync(() => {
          const error = cliOriginalError(thrownOf(cause));
          const failure = recordOf(error, "RELKIT_DOCTOR_FAILED");
          context.reporter.failure(failure);
          return failure.code === "RELKIT_DOCTOR_USAGE"
            ? CLI_EXIT_CODES.usage
            : CLI_EXIT_CODES.failure;
        });
      }),
    ),
);

/** Prints each check's record the way every other command does, under `error`. */
function resultJson(result: DoctorResult) {
  return {
    ...result,
    checks: result.checks.map(({ failure, ...check }) =>
      failure === undefined
        ? check
        : { ...check, error: failureJson(failure, { command: "doctor" }) },
    ),
  };
}

/**
 * Preserves the public Promise reporter and status contract.
 * @param args - Literal flags.
 * @param context - Existing reporter.
 * @param options - Native check overrides.
 * @returns Established exit status after finite check cleanup.
 */
export function runDoctor(
  args: readonly string[],
  context: Pick<CliCommandContext, "json" | "reporter" | "form">,
  options: DoctorOptions = {},
): Promise<number> {
  return runCliEffect(runDoctorEffect(args, context, options), doctorLiveLayer(options));
}
