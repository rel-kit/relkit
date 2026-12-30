/** Turns what a bundler reported into one failure with a cause for each error it located. */
import { stripVTControlCharacters } from "node:util";
import { CodedError, createFailure, type FailureInput } from "relkit/diagnostics/failure";

const CODE = "RELKIT_BUILD_FAILED";

/** An error as `bun build` prints it: its message, then the file, line and column on their own line. */
const LOCATED = /^error: (.+)\n\s+at (.+):(\d+):(\d+)$/gmu;
const ANY = /^error: /gmu;

/** An error of a bundler. */
export interface BundlerFinding {
  readonly message: string;
  /** The file, absolute or relative to the project; unknown for an error about the build itself. */
  readonly where?: { readonly file: string; readonly line: number; readonly column: number };
}

/** The bundler could not build the server. */
export class BundleError extends CodedError<typeof CODE> {
  /** @param input - The errors found, or the bundler's output when they have no location. */
  constructor(input: Pick<FailureInput, "message" | "causes" | "output">) {
    super({ ...input, code: CODE });
  }
}

/**
 * Builds the failure of errors a bundler returned as data.
 * @param findings - Every error.
 * @returns One failure whose causes are the errors.
 */
export function bundleError(findings: readonly BundlerFinding[]): BundleError {
  return new BundleError({
    message: "The bundler could not build the server.",
    causes: findings.map((finding) => createFailure({ code: CODE, ...finding })),
  });
}

/**
 * Builds the failure of a `bun build` process. Its output is the only place its errors are in.
 * @param output - What it wrote.
 * @param exitCode - Its exit status.
 * @returns A failure with a cause for each error, or with the whole output when one has no location.
 */
export function bunBundleError(output: string, exitCode: number): BundleError {
  // `FORCE_COLOR`, which some CI systems set, colors output that no terminal reads.
  const text = stripVTControlCharacters(output);
  const findings = [...text.matchAll(LOCATED)].map(
    ([, message = "", file = "", line, column]): BundlerFinding => ({
      message,
      where: { file, line: Number(line), column: Number(column) },
    }),
  );
  if (findings.length > 0 && findings.length === [...text.matchAll(ANY)].length) {
    return bundleError(findings);
  }

  return new BundleError({
    message: `The bundler stopped with exit code ${exitCode}.`,
    ...(text === "" ? {} : { output: { source: "bun build", text } }),
  });
}
