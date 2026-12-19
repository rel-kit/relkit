/**
 * The codes of the import commands (design D23, Labs): `relkit add service --from`, `relkit add
 * middleware <service>.<word>` and `relkit remove service`. Each failure is a `CliFailureError` with
 * its code and a plain message, which the CLI's error policy prints; a test checks every code
 * against the diagnostics catalog. `publicFailure` turns what the scaffold layer and the prompts
 * reject with into that form, keeping a `RELKIT_*` code they carry.
 */
import { CliFailureError } from "../cli-errors.js";
import { CLI_EXIT_CODES, fail } from "../main-support.js";

/**
 * The codes the import commands report.
 * @experimental
 */
export const IMPORT_COMMAND_CODES = {
  notInstalled: "RELKIT_SERVICE_IMPORT_NOT_INSTALLED",
  choiceRequired: "RELKIT_SERVICE_IMPORT_CHOICE_REQUIRED",
  mountConflict: "RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT",
  requirement: "RELKIT_SERVICE_IMPORT_REQUIREMENT",
  siblingMissing: "RELKIT_SERVICE_IMPORT_SIBLING_MISSING",
  notImport: "RELKIT_SERVICE_REMOVE_NOT_IMPORT",
  unknownMiddleware: "RELKIT_MIDDLEWARE_UNKNOWN",
  usage: "RELKIT_ADD_USAGE",
  collision: "RELKIT_ADD_COLLISION",
} as const;

/**
 * A failure of an import command.
 * @param code - One of `IMPORT_COMMAND_CODES`.
 * @param message - What happened and the next step.
 * @returns The failure; usage errors exit with the usage status.
 * @experimental
 */
export function importFailure(
  code: (typeof IMPORT_COMMAND_CODES)[keyof typeof IMPORT_COMMAND_CODES],
  message: string,
): CliFailureError {
  return fail(
    code,
    message,
    code === IMPORT_COMMAND_CODES.usage ? CLI_EXIT_CODES.usage : CLI_EXIT_CODES.failure,
  );
}

/**
 * The public form of a rejection from the scaffold layer, a prompt or an adapter.
 * @param error - The rejection, possibly wrapped in `cause`.
 * @returns A `CliFailureError` with the first `RELKIT_*` code along the cause chain, else
 *   `RELKIT_INTERNAL_ERROR` with the message.
 * @experimental
 */
export function publicFailure(error: unknown): CliFailureError {
  for (let current: unknown = error; current instanceof Error; current = current.cause) {
    if (current instanceof CliFailureError) return current;
    const code = (current as Error & { readonly code?: string }).code;
    if (typeof code === "string" && code.startsWith("RELKIT_"))
      return fail(
        code,
        current.message,
        code === IMPORT_COMMAND_CODES.usage ? CLI_EXIT_CODES.usage : CLI_EXIT_CODES.failure,
      );
  }
  return fail("RELKIT_INTERNAL_ERROR", error instanceof Error ? error.message : String(error));
}
