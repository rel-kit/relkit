/**
 * Reads what a `relkit` command found when another command ran it with `--json`. The result is on
 * its standard output only; everything else it printed is passed through as output.
 */

import { Array, Option, pipe, Schema } from "effect";
import type { Failure } from "relkit/diagnostics/failure";
import type { GeneratorCommandResult } from "./generator-process.types.js";
import {
  bareDiagnosticSchema,
  checkResultSchema,
  diagnosticSchema,
  doctorResultSchema,
  errorResultSchema,
  type NestedDiagnostic,
  type NestedDoctorCheck,
  type NestedRecord,
} from "./nested-result.schemas.js";

/** One error of a nested command, with the descriptor it is about. */
export interface NestedFinding {
  readonly failure: Failure;
  readonly descriptorId?: string;
}

/** What a nested command found and what else it printed. */
export interface NestedResult {
  /** The errors; empty when it passed or when nothing readable was printed. */
  readonly findings: readonly NestedFinding[];
  /** The text around the result, from both streams, without the result itself. */
  readonly text: string;
}

const decodeCheck = Schema.decodeUnknownOption(checkResultSchema);
const decodeError = Schema.decodeUnknownOption(errorResultSchema);
const decodeDiagnostic = Schema.decodeUnknownOption(diagnosticSchema);
const decodeBareDiagnostic = Schema.decodeUnknownOption(bareDiagnosticSchema);
const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));
const decodeDoctor = Schema.decodeUnknownOption(doctorResultSchema);

/**
 * Reads the result of a command that ran with `--json`.
 * @param result - Its captured streams.
 * @returns Its errors, also those of an older CLI, whose diagnostics have fewer fields.
 */
export function nestedResult({ stdout = "", stderr = "" }: GeneratorCommandResult): NestedResult {
  const lines = Array.map(stdout.split("\n"), splitLine);
  // The application may log an object with an `error` of its own, so a full result comes first.
  const maybeRead = Option.orElse(lastRead(lines, reportOf), () => lastRead(lines, errorOf));

  return Option.match(maybeRead, {
    onNone: () => ({ findings: [], text: joined([stdout, stderr]) }),
    onSome: ([findings, index]) => ({
      findings,
      text: joined([
        ...Array.map(lines, ({ before, json }, at) => (at === index ? before : before + json)),
        stderr,
      ]),
    }),
  });
}

/**
 * Joins what a program printed on both streams.
 * @param result - Its captured streams.
 * @returns The text, empty when it printed nothing.
 */
export function printedText({ stdout = "", stderr = "" }: GeneratorCommandResult): string {
  return joined([stdout, stderr]);
}

function joined(parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join("\n");
}

/** One line of standard output, apart at its first brace. */
interface OutputLine {
  /** Text the application wrote without a line end, which then stands before a result. */
  readonly before: string;
  readonly json: string;
  /** What the JSON holds; undefined when it is not JSON. */
  readonly value: unknown;
}

function splitLine(line: string): OutputLine {
  const start = line.indexOf("{");
  const at = start === -1 ? line.length : start;
  const json = line.slice(at);

  return {
    before: line.slice(0, at),
    json,
    value: Option.getOrUndefined(decodeJson(json)),
  };
}

type Findings = readonly NestedFinding[];

function lastRead(
  lines: readonly OutputLine[],
  read: (value: unknown) => Option.Option<Findings>,
): Option.Option<readonly [Findings, number]> {
  return Array.last(
    Array.getSomes(
      Array.map(lines, ({ value }, index) =>
        Option.map(read(value), (findings) => [findings, index] as const),
      ),
    ),
  );
}

/** Reads the result of a check or of a doctor. */
function reportOf(value: unknown): Option.Option<Findings> {
  return decodeCheck(value).pipe(
    Option.map(({ diagnostics }) =>
      pipe(
        diagnostics,
        Array.map(diagnosticOf),
        Array.getSomes,
        Array.filter(isError),
        Array.map(findingOf),
      ),
    ),
    Option.orElse(() =>
      Option.map(decodeDoctor(value), ({ checks }) =>
        Array.map(
          Array.filter(checks, ({ ok }) => !ok),
          unmetCheck,
        ),
      ),
    ),
  );
}

/** Reads the error a command stopped with before it had a result. */
function errorOf(value: unknown): Option.Option<Findings> {
  return Option.map(decodeError(value), ({ error }) => [{ failure: recordOf(error) }]);
}

/** Reads a diagnostic; one with a field of another shape keeps its code and message. */
function diagnosticOf(value: unknown): Option.Option<NestedDiagnostic> {
  return Option.orElse(decodeDiagnostic(value), () => decodeBareDiagnostic(value));
}

/** A severity this version does not know is not taken for harmless. */
function isError({ severity }: NestedDiagnostic): boolean {
  return severity !== "warning" && severity !== "info";
}

function findingOf(diagnostic: NestedDiagnostic): NestedFinding {
  const { file, line, column, descriptorId, documentationPath, causes, ...fields } = diagnostic;
  const where =
    file === undefined
      ? {}
      : {
          where: {
            file,
            ...(line === undefined ? {} : { line }),
            ...(column === undefined ? {} : { column }),
          },
        };

  return {
    failure: {
      ...fields,
      severity: "error",
      ...where,
      ...(documentationPath === undefined ? {} : { docs: documentationPath }),
      ...(causes === undefined ? {} : { causes: Array.map(causes, recordOf) }),
    },
    ...(descriptorId === undefined ? {} : { descriptorId }),
  };
}

/** A prerequisite has no code of its own; the failure that wraps it brings one. */
function unmetCheck({ message, details = {} }: NestedDoctorCheck): NestedFinding {
  const { command, reason } = details;

  return {
    failure: {
      code: "RELKIT_CREATE_DOCTOR_FAILED",
      severity: "error",
      message,
      ...(Array.isArray(reason)
        ? {
            output: {
              source: typeof command === "string" ? command : "the check",
              text: reason.join("\n"),
            },
          }
        : {}),
    },
  };
}

/** Turns a printed failure back into a record. */
function recordOf({ fix, causes, ...fields }: NestedRecord): Failure {
  return {
    ...fields,
    severity: "error",
    ...(fix === undefined ? {} : { fix: typeof fix === "string" ? { text: fix } : fix }),
    ...(causes === undefined ? {} : { causes: Array.map(causes, recordOf) }),
  };
}
