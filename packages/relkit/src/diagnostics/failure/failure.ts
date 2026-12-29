/** Builds failure records and reads them back off any error, across copies of `relkit`. */

import type {
  Failure,
  FailureFix,
  FailureInput,
  FailureOutput,
  FailureRelated,
} from "./failure.types.js";
import { redactText } from "./redact.js";

/** A chain longer than this is a cycle or repeats itself. */
const DEEPEST_CAUSE = 8;

const ERROR_PAGES = "https://relkit.dev/docs/errors/";

const SEVERITIES: ReadonlySet<string> = new Set(["info", "warning", "error"]);

/**
 * Creates a record. Its causes and passed-through output are masked here, before the record can be
 * printed, written, sent to another process or returned as JSON.
 * @param input - The fields of the failure.
 * @param secrets - Exact values to mask in causes and output.
 * @returns The record.
 * @example createFailure({ code: "RELKIT_PROJECT_REQUIRED", message: "No package.json was found." });
 */
export function createFailure(input: FailureInput, secrets: readonly string[] = []): Failure {
  const { causes, output, ...fields } = input;

  return {
    severity: "error",
    ...fields,
    ...(causes === undefined
      ? {}
      : { causes: causes.map((cause) => redactFailure(cause, secrets)) }),
    ...(output === undefined ? {} : { output: redactOutput(output, secrets) }),
  };
}

/**
 * Creates the record of an error a library throws, with the docs page of its code. A library does
 * not load the code catalog, so an error whose page is not the generated one names it in `docs`.
 * @param input - The fields of the failure.
 * @returns The record.
 * @example codedFailure({ code: "RELKIT_PDF_FONT_MISSING", message, fix: { text } });
 */
export function codedFailure(input: FailureInput): Failure {
  return createFailure({ docs: `${ERROR_PAGES}${slug(input.code)}`, ...input });
}

/**
 * Creates the record of an error that found several problems at once.
 * @param code - The code of the error, which is that of its first problem.
 * @param issues - The problems, in order.
 * @returns A record of the one problem, or one that wraps each of several.
 */
export function issuesFailure(
  code: string,
  issues: readonly { readonly code: string; readonly message: string }[],
): Failure {
  const message = issues.map((issue) => issue.message).join("; ");

  return codedFailure({
    code,
    message,
    ...(issues.length < 2
      ? {}
      : {
          causes: issues.map((issue) => codedFailure({ code: issue.code, message: issue.message })),
        }),
  });
}

/**
 * Masks the secrets in every text of a record, for a failure whose words come from elsewhere.
 * @param failure - The record.
 * @param secrets - Exact values to mask.
 * @returns The masked record.
 */
export function redactFailure(failure: Failure, secrets: readonly string[] = []): Failure {
  const { headline, message, frame, found, expected, fix, suggestion, outcome, ...rest } = failure;
  const masked = (name: string, text: string | undefined) =>
    text === undefined ? {} : { [name]: redactText(text, secrets) };

  return createFailure(
    {
      ...rest,
      message: redactText(message, secrets),
      ...masked("headline", headline),
      ...masked("frame", frame),
      ...masked("found", found),
      ...masked("expected", expected),
      ...(fix === undefined ? {} : { fix: redactFix(fix, secrets) }),
      ...masked("suggestion", suggestion),
      ...masked("outcome", outcome),
      ...(rest.related === undefined
        ? {}
        : { related: rest.related.map((related) => redactRelated(related, secrets)) }),
    },
    secrets,
  );
}

/**
 * Reads the record of an error: the one it carries, or one built from its `RELKIT_*` code. An error
 * without a code that wraps a coded one keeps its own words and takes that code.
 * @typeParam Thrown - The caught value, narrowed here.
 * @param thrown - The caught value.
 * @param secrets - Exact values to mask in words RelKit did not write.
 * @returns The record, or undefined when neither the value nor what caused it has a code.
 */
export function failureOf<Thrown>(
  thrown: Thrown,
  secrets: readonly string[] = [],
): Failure | undefined {
  return readFailure(thrown, secrets, 0);
}

/**
 * Turns any caught value into the cause of another failure. A value without a RelKit code takes the
 * code of the failure that wraps it.
 * @typeParam Thrown - The caught value, narrowed here.
 * @param thrown - The caught value.
 * @param code - The code of the wrapping failure.
 * @param secrets - Exact values to mask.
 * @returns The masked cause.
 * @example createFailure({ code, message: "The migration failed.", causes: [causeOf(error, code)] });
 */
export function causeOf<Thrown>(
  thrown: Thrown,
  code: string,
  secrets: readonly string[] = [],
): Failure {
  return (
    failureOf(thrown, secrets) ??
    redactFailure(createFailure({ code, message: thrownText(thrown) }), secrets)
  );
}

/**
 * Tells whether a value is a failure record, also one that another copy of `relkit` made or that
 * came from another process.
 * @typeParam Value - The value to test.
 * @param value - The value to test.
 * @returns Whether it has the code, message and severity of a record.
 */
export function isFailure<Value>(value: Value): value is Value & Failure {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    typeof value.code === "string" &&
    "message" in value &&
    typeof value.message === "string" &&
    "severity" in value &&
    typeof value.severity === "string" &&
    SEVERITIES.has(value.severity)
  );
}

function readFailure<Thrown>(
  thrown: Thrown,
  secrets: readonly string[],
  depth: number,
): Failure | undefined {
  if (depth > DEEPEST_CAUSE || typeof thrown !== "object" || thrown === null) {
    return undefined;
  }

  // Read once: an error may build its record, and that of its causes, on each read.
  const carried = "failure" in thrown ? thrown.failure : undefined;
  if (isFailure(carried)) {
    return redactFailure(carried, secrets);
  }

  const cause = "cause" in thrown ? readFailure(thrown.cause, secrets, depth + 1) : undefined;
  const code =
    "code" in thrown && typeof thrown.code === "string" && isRelkitCode(thrown.code)
      ? thrown.code
      : cause?.code;
  if (code === undefined) {
    return undefined;
  }

  const message = thrownText(thrown);

  return cause !== undefined && cause.code === code && cause.message === message
    ? cause
    : redactFailure(
        createFailure({ code, message, ...(cause === undefined ? {} : { causes: [cause] }) }),
        secrets,
      );
}

function slug(code: string): string {
  return code.toLowerCase().replaceAll("_", "-");
}

function isRelkitCode(code: string): boolean {
  return code.startsWith("RELKIT_");
}

/** The words of a thrown value. An aggregate or a failed system call may have an empty message. */
function thrownText<Thrown>(thrown: Thrown): string {
  if (thrown instanceof AggregateError && thrown.message === "") {
    return thrown.errors.map((error) => thrownText(error)).join("; ");
  } else if (thrown instanceof Error) {
    return thrown.message === "" ? thrown.name : thrown.message;
  } else {
    return String(thrown);
  }
}

function redactFix(fix: FailureFix, secrets: readonly string[]): FailureFix {
  const { text, command, note } = fix;

  return {
    ...fix,
    text: redactText(text, secrets),
    ...(command === undefined ? {} : { command: redactText(command, secrets) }),
    ...(note === undefined ? {} : { note: redactText(note, secrets) }),
  };
}

function redactRelated(related: FailureRelated, secrets: readonly string[]): FailureRelated {
  const { message, frame } = related;

  return {
    ...related,
    ...(message === undefined ? {} : { message: redactText(message, secrets) }),
    ...(frame === undefined ? {} : { frame: redactText(frame, secrets) }),
  };
}

/** Colors are for the terminal the tool wrote to; a file or `--json` would show them as codes. */
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/gu;

function redactOutput(output: FailureOutput, secrets: readonly string[]): FailureOutput {
  return { ...output, text: redactText(output.text.replace(ANSI, ""), secrets) };
}
