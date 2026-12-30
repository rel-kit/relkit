/**
 * Writes the one log record of a request that ends in a generic 500, or of background work that
 * failed. In development it names the code that failed, its file, the line of the throw and each refused field; any other mode records
 * only the code and the ID, because messages, stacks and paths can hold what production must not
 * write.
 */
import { frameworkTrace } from "../invocation/index.js";
import { redactFailureDetail } from "../runtime-effect/index.js";
import { Effect } from "effect";
import { projectFrame } from "./project-frame.js";
import type { RequestOwner } from "./request-owner.js";
import type { ResponseMappingOptions } from "./response-mapping.types.js";

/** Work that failed without a request that waits for it. */
export interface FailedWork {
  /** The component of its log record, when that is not `http`. */
  readonly component?: string;
  /** Starts the sentence of the record, such as "Job attempt". */
  readonly name: string;
  /** Its IDs, as fields of the record. */
  readonly details: Readonly<Record<string, string | number>>;
}

/** What a log record of a failed request needs from its request. */
export interface RequestFailureOptions extends Pick<
  ResponseMappingOptions,
  "mode" | "owner" | "projectRoot" | "requestId" | "traceId"
> {
  /** Set when no request failed. */
  readonly work?: FailedWork;
}

/** Why a request ended in a generic 500. */
export interface RequestFailure {
  readonly code: string;
  /** Names the kind of failure in a record without a message. */
  readonly type: string;
  readonly kind?: string;
  /** The function that failed, when it can be another than the one the request called. */
  readonly functionId?: string;
  /** RelKit's own sentence; without one, the words of the error stand in the record. */
  readonly summary?: string;
  /** Lines under the sentence, such as the refused fields. */
  readonly findings?: () => readonly string[];
  /** What was thrown. */
  readonly thrown?: unknown;
  /** The stack of a failure whose error has none. */
  readonly stack?: string;
}

/** OpenTelemetry exception attributes of one recorded failure. */
interface ExceptionAttributes {
  readonly "exception.type": string;
  readonly "exception.message"?: string;
  readonly "exception.stacktrace"?: string;
}

/**
 * Writes one error log record and one `exception` event on the request span.
 * @param failure - Why the request failed.
 * @param options - The mode, the owner and the IDs of the request.
 * @returns An effect that records the failure; it never fails.
 */
export const recordRequestFailure = Effect.fn("ResponseMapping.recordRequestFailure")(function* (
  failure: RequestFailure,
  options: RequestFailureOptions,
) {
  const { requestId, traceId, work } = options;
  const owner = blamed(failure, options.owner);
  const exception =
    options.mode === "development"
      ? developmentException(failure)
      : { "exception.type": failure.type };
  const lines =
    options.mode === "development" ? details(failure, exception, { ...options, owner }) : [];
  frameworkTrace.event("exception", { ...exception });
  yield* Effect.logError([headline(failure, exception, work), ...lines].join("\n")).pipe(
    Effect.annotateLogs({
      ...exception,
      "relkit.error.code": failure.code,
      ...(failure.kind === undefined ? {} : { "relkit.error.kind": failure.kind }),
      ...ownerFields(owner),
      ...work?.details,
      ...(requestId === undefined ? {} : { requestId }),
      ...(traceId === undefined ? {} : { traceId }),
    }),
  );
});

function headline(
  failure: RequestFailure,
  exception: ExceptionAttributes,
  work: FailedWork | undefined,
): string {
  const { "exception.type": type, "exception.message": message } = exception;
  if (message === undefined) {
    return `${work?.name ?? "Request"} failed: ${type} (${failure.code}).`;
  }

  const sentence = failure.summary === undefined ? `${type}: ${message}` : message;

  // A request has a line of its own; this record is the only one of other work.
  return work === undefined ? sentence : `${work.name} failed: ${sentence}`;
}

/**
 * Reads something of the application's error that can throw, so the record of the error itself is
 * always written.
 * @typeParam Value - What is read.
 * @param read - Reads it.
 * @param otherwise - Stands in for it when reading throws.
 * @returns What was read, or the other value.
 */
export function orElse<Value>(read: () => Value, otherwise: Value): Value {
  try {
    return read();
  } catch {
    // The record goes without this detail.
    return otherwise;
  }
}

/** The function that failed, which another one may have called; else whose code ran. */
function blamed(
  { functionId }: RequestFailure,
  owner: RequestOwner | undefined,
): RequestOwner | undefined {
  if (functionId === undefined || functionId === owner?.id) {
    return owner;
  }

  const file = owner?.functionFile?.(functionId);

  return { kind: "function", id: functionId, ...(file === undefined ? {} : { file }) };
}

/** Function and service IDs have a place of their own in a log record. */
function ownerFields(owner: RequestOwner | undefined): Readonly<Record<string, string>> {
  if (owner === undefined) {
    return {};
  }

  return owner.kind === "function"
    ? { functionId: owner.id }
    : { [`relkit.${owner.kind}.id`]: owner.id };
}

function details(
  failure: RequestFailure,
  exception: ExceptionAttributes,
  {
    owner,
    projectRoot,
    work,
  }: { readonly owner: RequestOwner | undefined } & Pick<
    RequestFailureOptions,
    "projectRoot" | "work"
  >,
): readonly string[] {
  const { "exception.stacktrace": stack } = exception;
  const frame =
    stack === undefined || projectRoot === undefined ? undefined : projectFrame(stack, projectRoot);
  const thrownHere = frame !== undefined && frame.file === owner?.file;
  const file = thrownHere ? `${frame.file}:${frame.line}:${frame.column}` : owner?.file;

  return [
    ...(owner === undefined
      ? []
      : [`${owner.kind} ${owner.id}${file === undefined ? "" : ` (${file})`}`]),
    ...(frame === undefined || thrownHere
      ? []
      : [`at ${frame.file}:${frame.line}:${frame.column}`]),
    ...Object.entries(work?.details ?? {}).map(([name, value]) => `${labelOf(name)} ${value}`),
    ...orElse(() => causeLines(failure.thrown), []),
    ...orElse(() => failure.findings?.() ?? [], []),
  ];
}

/**
 * The first cause behind the error, such as the answer of a model behind a failed agent. RelKit's
 * database errors leave out what the driver said, since it quotes stored values, and so does this.
 */
function causeLines(thrown: unknown): readonly string[] {
  if (isDatabaseError(thrown)) {
    return [];
  }

  const detail = redactFailureDetail(thrown, undefined, undefined, true);
  const { cause } = (detail ?? {}) as { readonly cause?: unknown };
  const { name, message } = (cause ?? {}) as Readonly<Record<string, unknown>>;

  return typeof name === "string" && typeof message === "string"
    ? [`caused by ${name}: ${withoutQueryParameters(message)}`]
    : [];
}

function isDatabaseError(thrown: unknown): boolean {
  return (
    typeof thrown === "object" &&
    thrown !== null &&
    "code" in thrown &&
    String(thrown.code).startsWith("RELKIT_DB_")
  );
}

/** "relkit.event.instance.id" is a field for a query; "event instance" is what a person reads. */
function labelOf(field: string): string {
  return field.replace(/^relkit\.|\.id$/g, "").replaceAll(".", " ");
}

/** Reads the redacted words of a failure, without running an accessor of the application. */
function developmentException(failure: RequestFailure): ExceptionAttributes {
  if (failure.summary !== undefined) {
    return { "exception.type": failure.type, "exception.message": failure.summary };
  }

  const cause: unknown = redactFailureDetail(failure.thrown);
  if (cause === null || typeof cause !== "object" || Array.isArray(cause)) {
    return { "exception.type": failure.type };
  }

  const {
    name,
    message,
    stack = redactFailureDetail(failure.stack),
  } = cause as Readonly<Record<string, unknown>>;

  return {
    "exception.type": typeof name === "string" ? name : failure.type,
    ...(typeof message === "string"
      ? { "exception.message": withoutQueryParameters(message) }
      : {}),
    ...(typeof stack === "string" ? { "exception.stacktrace": withoutQueryParameters(stack) } : {}),
  };
}

/** Masks the bound parameters a database driver appends to a failed query's message
 * (`Failed query: … params: …`), so recorded values never include request data.
 * @param text - Redacted message or stack.
 * @returns The text with every `params:` list replaced by a marker.
 */
export function withoutQueryParameters(text: string): string {
  return text.replace(/\bparams:[^\n]*/gi, "params: [REDACTED]");
}
