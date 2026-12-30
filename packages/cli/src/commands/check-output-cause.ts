/** Keeps what the evaluator's process printed when the process itself failed. */
import { createFailure, redactText, type Failure } from "relkit/diagnostics/failure";

/** The parts of an evaluator failure that describe its process. */
interface ProcessFailure {
  readonly code: string;
  readonly message: string;
  readonly module?: string;
  readonly exitCode?: number;
  readonly stdout?: string;
  readonly stderr?: string;
}

/**
 * Builds the cause of a failed evaluator process. A file that failed to load has its own error and
 * place, and shares the output with every other file, so it gets none.
 * @param failure - Evaluator failure.
 * @returns The `causes` field with the exit status and the output, or nothing when neither is known.
 */
export function outputCause(failure: ProcessFailure): { readonly causes?: readonly Failure[] } {
  const { code, message, module, exitCode, stdout = "", stderr = "" } = failure;
  const text = redactText([stdout, stderr].filter((part) => part.trim() !== "").join("\n"));
  if (module !== undefined || (exitCode === undefined && text === "")) {
    return {};
  }

  return {
    causes: [
      createFailure({
        code,
        message,
        ...(exitCode === undefined ? {} : { found: `exit code ${exitCode}` }),
        ...(text === "" ? {} : { output: { source: "your application", text } }),
      }),
    ],
  };
}
