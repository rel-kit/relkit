import { ORPCError } from "@relkit/client";
import { Schema } from "effect";
import { createFailure, systemFailure } from "relkit/diagnostics/failure";
import { recordOf } from "../cli-failure.js";
import { JobsCommandError } from "./jobs-error.js";
import { JobsRecordSchema } from "./jobs.schemas.js";
import type { JobsUnknownReceipt } from "./jobs.types.js";

/** The system's words for a server that was never reached, so it cannot have taken the job. */
const NOT_SENT: ReadonlySet<string> = new Set(["ECONNREFUSED", "ConnectionRefused", "ENOTFOUND"]);

/** One submission, as it has to be repeated when its outcome is not known. */
export interface JobSubmission {
  readonly job: string;
  readonly inputFile: string;
  readonly operationId: string;
  readonly idempotencyKey?: string | undefined;
  readonly delay?: string | undefined;
  readonly at?: string | undefined;
  /** The project, when the command named one. */
  readonly projectRoot?: string | undefined;
}

/**
 * Tells a job the server refused, or never saw, from one it may have taken.
 * @typeParam Thrown - Original rejection, narrowed here.
 * @param error - Original rejection.
 * @param submission - The submission, with its caller or generated operation identity.
 * @returns The failure. Only an outcome that is not known asks to repeat the same submission.
 */
export function triggerError<Thrown>(error: Thrown, submission: JobSubmission): JobsCommandError {
  if (error instanceof JobsCommandError) {
    return error;
  } else if (error instanceof ORPCError && !isUnknown(error)) {
    return requestError(`The server refused the job: ${error.message}`, error.code);
  }

  const system = systemFailure(error);
  if (system?.found !== undefined && NOT_SENT.has(system.found)) {
    return requestError(`The job was not sent. ${system.message}`, system.found);
  }

  return unknownError(error, submission);
}

function requestError(message: string, found: string | undefined): JobsCommandError {
  const code = "RELKIT_JOBS_REQUEST_FAILED";

  return new JobsCommandError(
    code,
    message,
    createFailure({ code, message, ...(found === undefined ? {} : { found }) }),
  );
}

function unknownError<Thrown>(error: Thrown, submission: JobSubmission): JobsCommandError {
  const code = "RELKIT_JOB_SUBMISSION_UNKNOWN";
  const receipt = unknownReceipt(error);
  const operationId = receipt?.operationId ?? submission.operationId;
  const key = receipt?.idempotencyKey ?? submission.idempotencyKey;
  const reason = recordOf(error, code).message;
  const details = [
    `operationId=${operationId}`,
    ...(key === undefined ? [] : [`idempotencyKey=${key}`]),
  ].join(", ");
  const message = `Job trigger outcome is unknown; ${details}. ${reason}`;
  const command = commandLine("relkit jobs trigger", {
    job: submission.job,
    "input-file": submission.inputFile,
    "operation-id": operationId,
    "idempotency-key": key,
    delay: submission.delay,
    at: submission.at,
    "project-root": submission.projectRoot,
  });

  return new JobsCommandError(
    code,
    message,
    createFailure({
      code,
      message,
      fix: { text: "Send it again as the same operation, so the job does not run twice:", command },
    }),
  );
}

/** Writes a command to paste; a value with a space or a sign of the shell is quoted. */
function commandLine(
  command: string,
  options: Readonly<Record<string, string | undefined>>,
): string {
  const flags = Object.entries(options).flatMap(([name, value]) =>
    value === undefined ? [] : [`--${name} ${shellWord(value)}`],
  );

  return [command, ...flags].join(" ");
}

function shellWord(value: string): string {
  return /^[\w@%+=:,./-]+$/u.test(value) ? value : `'${value.replaceAll("'", "'\\''")}'`;
}

/**
 * Says why a watch ended early: the server refused it, or the stream was lost.
 * @typeParam Thrown - Original rejection, narrowed when it is read.
 * @param error - Original rejection of the stream.
 * @param runId - The run that was watched.
 * @returns The failure. A lost stream gives the command that watches the run again.
 */
export function watchError<Thrown>(error: Thrown, runId: string): JobsCommandError {
  const code = "RELKIT_JOBS_REQUEST_FAILED";
  if (error instanceof JobsCommandError) {
    return error;
  } else if (error instanceof ORPCError && !isUnknown(error)) {
    return requestError(
      `The server refused the watch of run ${runId}: ${error.message}`,
      error.code,
    );
  }

  const message = `The watch of run ${runId} was lost, which does not stop the run. ${recordOf(error, code).message}`;

  return new JobsCommandError(
    code,
    message,
    createFailure({
      code,
      message,
      fix: {
        text: "Watch it again:",
        command: commandLine("relkit jobs runs watch", { "run-id": runId }),
      },
    }),
  );
}

/**
 * Resolves public names from compiler/server definition projections.
 * @param values - Untrusted definition list.
 * @param jobId - Existing ID, durable ID or name.
 * @returns Optional declared public name.
 */
export function findJobName(values: unknown, jobId: string): string | undefined {
  if (!Array.isArray(values)) return undefined;
  const value: unknown = values.find((entry: unknown) => {
    const item = jobsRecord(entry);
    return item !== undefined && (item.id === jobId || item.jobId === jobId || item.name === jobId);
  });
  return jobsText(jobsRecord(value)?.name);
}

/**
 * Narrows unknown object JSON while retaining its original identity.
 * @param value - Untrusted JSON value.
 * @returns The accepted record, excluding arrays and primitive values.
 */
export function jobsRecord(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return Schema.is(JobsRecordSchema)(value) ? value : undefined;
}

/**
 * Selects existing nonempty public text without coercion.
 * @param value - Untrusted JSON field.
 * @returns The original nonempty string when accepted.
 */
export function jobsText(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Classifies the existing ambiguous native procedure outcomes.
 * @param error - Original oRPC error.
 * @returns Whether submission may already have been accepted.
 */
function isUnknown(error: ORPCError<string, unknown>): boolean {
  return (
    error.code === "RELKIT_JOB_SUBMISSION_UNKNOWN" ||
    unknownReceipt(error) !== undefined ||
    [
      "BAD_GATEWAY",
      "CLIENT_CLOSED_REQUEST",
      "GATEWAY_TIMEOUT",
      "INTERNAL_SERVER_ERROR",
      "MALFORMED_ORPC_RESPONSE",
    ].includes(error.code)
  );
}

/**
 * Reads recovery identifiers from the declared native error payload.
 * @param error - Original oRPC rejection.
 * @returns An accepted receipt with unchanged operation/key values.
 */
function unknownReceipt(error: unknown): JobsUnknownReceipt | undefined {
  const candidate = error instanceof ORPCError ? jobsRecord(error.data) : undefined;
  const operationId = jobsText(candidate?.operationId);
  if (operationId === undefined) return undefined;
  const idempotencyKey = jobsText(candidate?.idempotencyKey);
  return { operationId, ...(idempotencyKey === undefined ? {} : { idempotencyKey }) };
}
