import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ConfigValidationError, loadConfig, type LoadedToolingConfig } from "../compiler/index.js";
import { Effect } from "effect";
import { failureOfDiagnostic } from "relkit/diagnostics";
import { createFailure } from "relkit/diagnostics/failure";
import { cliOriginalError, cliTry } from "../cli-errors.js";
import { observeCli } from "../cli-runtime.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { applicationFailure } from "../supervisor/application-failure.js";
import { checkFailureDiagnosticsEffect } from "./check-support.js";
import { CliModules } from "../services/modules.service.js";
import { isAppDescriptor } from "./doctor-compat.js";
import type { DoctorCheck } from "./doctor.types.js";

/**
 * Validates tooling configuration without erasing its owner-provided diagnostics.
 * @param root - Project root.
 * @returns The existing report and optional validated configuration.
 */
export const checkConfigEffect = Effect.fn("Doctor.config")(
  function* (root: string) {
    const modules = yield* CliModules;
    const result = yield* modules
      .load(`${pathToFileURL(join(root, "relkit.config.ts")).href}?relkit_doctor=1`)
      .pipe(
        Effect.flatMap((loaded) =>
          cliTry("doctor.config", () => loadConfig(loaded.default ?? loaded, root)),
        ),
        Effect.result,
      );
    if (result._tag === "Success")
      return {
        config: result.success,
        check: { name: "config", ok: true, message: "relkit.config.ts is valid." },
      };
    const error = cliOriginalError(result.failure);
    const path = join(root, "relkit.config.ts");
    const missing = !(yield* (yield* CliFileSystem).exists(path));

    return {
      config: undefined,
      check: {
        name: "config",
        ok: false,
        message: missing
          ? "relkit.config.ts was not found."
          : `Invalid relkit.config.ts (${invalidDetail(error)}).`,
        ...(missing ? {} : { failure: yield* configFailure(error, root, path) }),
      },
    };
  },
  (effect) => observeCli("doctor.config", effect),
);

function invalidDetail<Thrown>(error: Thrown): string {
  return error instanceof ConfigValidationError
    ? error.issues.map((issue) => `${issue.path}:${issue.code}`).join(", ")
    : "file could not be loaded";
}

/** Says which settings are wrong and where, or what the file threw. */
const configFailure = Effect.fnUntraced(function* <Thrown>(
  error: Thrown,
  root: string,
  path: string,
) {
  if (!(error instanceof ConfigValidationError)) {
    return applicationFailure(error, root);
  }

  const causes = (yield* checkFailureDiagnosticsEffect(error, root, path)).map((diagnostic) =>
    failureOfDiagnostic(diagnostic),
  );
  const [first] = causes;

  return first !== undefined && causes.length === 1
    ? first
    : createFailure({
        code: "RELKIT_CHECK_FAILED",
        message: `${causes.length} settings are not valid.`,
        causes,
      });
});

/**
 * Checks the application's descriptor using the existing opaque marker contract.
 * @param root - Project root.
 * @param config - Already validated tooling configuration.
 * @returns A lazy application prerequisite result.
 */
export const checkAppEffect = Effect.fn("Doctor.app")(
  function* (
    root: string,
    config: LoadedToolingConfig | undefined,
  ): Effect.fn.Return<DoctorCheck, never, CliModules> {
    if (config === undefined)
      return {
        name: "app",
        ok: false,
        message: "App cannot be checked because config is invalid.",
      };
    return yield* (yield* CliModules)
      .load(`${pathToFileURL(resolve(root, "relkit.config.ts")).href}?relkit_doctor_app=1`)
      .pipe(
        Effect.map((loaded) => {
          const ok = isAppDescriptor(loaded.default);
          return {
            name: "app",
            ok,
            message: ok
              ? "relkit.config.ts defines the application."
              : "relkit.config.ts is not a valid app config.",
          };
        }),
        Effect.catchTag("CliAdapterError", (error) =>
          Effect.succeed({
            name: "app",
            ok: false,
            message: "relkit.config.ts could not be loaded.",
            failure: applicationFailure(cliOriginalError(error), root),
          }),
        ),
      );
  },
  (effect) => observeCli("doctor.app", effect),
);
