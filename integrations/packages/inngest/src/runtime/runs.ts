import type { JsonValue } from "relkit/contracts";
import type { TracePropagation } from "relkit/contracts";
import type { RunHandle, RunSnapshot } from "relkit/contracts/jobs";
import { wasNeverSent } from "relkit/diagnostics/failure";
import { date, hashSigningKey, number, record, rows, text } from "./runs-support.js";
import { url } from "./support.js";

/** @experimental */
export const MAX_LOCAL_INDEX_ENTRIES = 1_000;

/** @experimental */
export interface InngestRunMetadata extends RunHandle {
  readonly eventId: string;
  readonly input?: JsonValue;
  readonly inputHash?: string;
  readonly inputSchemaHash?: string;
  readonly buildId: string;
  readonly service: string;
  readonly scope?: string;
  readonly acceptanceIdentity?: string;
  readonly occurrenceIdentity?: string;
  readonly parentRunId?: string;
  readonly scheduledFor?: string;
  readonly retryOfRunId?: string;
  readonly tags?: readonly string[];
  readonly correlationId?: string;
  readonly propagation?: TracePropagation;
  readonly serviceGeneration?: string;
}

/** @experimental */
export class InngestApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "InngestApiRequestError";
  }
}

/** @experimental */
export interface InngestRunApi {
  readonly eventRuns: (
    eventId: string,
    signal?: AbortSignal,
  ) => Promise<readonly Record<string, unknown>[]>;
  readonly run: (runId: string, signal?: AbortSignal) => Promise<Record<string, unknown>>;
  readonly cancel: (
    runId: string,
    reason: string | undefined,
    signal?: AbortSignal,
  ) => Promise<Record<string, unknown>>;
  readonly retry: (runId: string, signal?: AbortSignal) => Promise<Record<string, unknown>>;
}

/** @experimental */
export function createInngestRunApi(options: {
  readonly baseUrl: string;
  readonly signingKey?: string;
  readonly fetch?: typeof globalThis.fetch;
}): InngestRunApi {
  url(options.baseUrl);
  const fetcher = options.fetch ?? globalThis.fetch;
  const request = async (
    path: string,
    init: RequestInit = {},
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>> => {
    // codeql[js/request-forgery]
    const response = await fetcher(`${options.baseUrl.replace(/\/$/u, "")}${path}`, {
      ...init,
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        ...(options.signingKey === undefined
          ? {}
          : { authorization: `Bearer ${hashSigningKey(options.signingKey)}` }),
        ...(init.headers ?? {}),
      },
      redirect: "error",
      ...(signal === undefined ? {} : { signal }),
    });
    // The status decides, also when the text of a refusal breaks off.
    const text = response.ok ? await response.text() : await response.text().catch(unreadable);
    if (!response.ok)
      throw new InngestApiRequestError(
        response.status,
        `Inngest native API request failed (${response.status}).`,
        // The answer says which key or run was refused; the error's own sentence stays without it.
        { cause: new Error(text.trim().slice(0, 500) || "The answer was empty.") },
      );
    const body = text === "" ? {} : parsedAnswer(text);
    if (body === null || typeof body !== "object" || Array.isArray(body)) return {};
    return body as Record<string, unknown>;
  };
  return Object.freeze({
    eventRuns: async (eventId: string, signal?: AbortSignal) => {
      const body = await request(
        `/v2/events/${encodeURIComponent(eventId)}/runs?limit=40`,
        {},
        signal,
      );
      return rows(body.data);
    },
    run: async (runId: string, signal?: AbortSignal) => {
      const body = await request(`/v1/runs/${encodeURIComponent(runId)}`, {}, signal);
      return record(body.data) ?? body;
    },
    cancel: async (runId: string, reason: string | undefined, signal?: AbortSignal) =>
      request(
        `/v1/runs/${encodeURIComponent(runId)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify(reason === undefined ? {} : { reason }),
        },
        signal,
      ),
    retry: async (runId: string, signal?: AbortSignal) =>
      request(`/v1/runs/${encodeURIComponent(runId)}/retry`, { method: "POST" }, signal),
  });
}

/** Says why the text of a refusal is missing. */
function unreadable(error: unknown): string {
  return `The answer broke off: ${error instanceof Error ? error.message : String(error)}.`;
}

/** An answer that is no JSON, such as the page of a proxy, is not the API's. */
function parsedAnswer(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new Error("The Inngest API answered with something other than JSON.", { cause });
  }
}

/** Inngest stores the error of a run as text or as an object with its name and message. */
function runErrorText(error: unknown): string {
  const { message, name } = record(error) ?? { message: error };

  return [message, name].find(isText) ?? "The run failed.";
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

/** @experimental */
export function snapshot(
  value: Record<string, unknown>,
  metadata: InngestRunMetadata,
  observedAt = new Date().toISOString(),
): RunSnapshot {
  const status = statusOf(value.status);
  const output = Object.hasOwn(value, "output") ? value.output : value.result;
  const base = {
    accepted: true as const,
    runId: text(value.run_id ?? value.runId ?? metadata.runId, metadata.runId),
    jobId: metadata.jobId,
    taskId: metadata.taskId,
    taskVersion: metadata.taskVersion,
    acceptedAt: metadata.acceptedAt,
    buildId: metadata.buildId,
    service: metadata.service,
    status,
    observedAt,
    resultAvailability:
      status === "completed" ? (output === undefined ? "void" : "available") : "pending",
    ...(metadata.input === undefined ? {} : { input: metadata.input }),
    ...(metadata.inputHash === undefined ? {} : { inputHash: metadata.inputHash }),
    ...(metadata.inputSchemaHash === undefined
      ? {}
      : { inputSchemaHash: metadata.inputSchemaHash }),
    ...(metadata.scope === undefined ? {} : { scope: metadata.scope }),
    ...(metadata.acceptanceIdentity === undefined
      ? {}
      : { acceptanceIdentity: metadata.acceptanceIdentity }),
    ...(metadata.parentRunId === undefined ? {} : { parentRunId: metadata.parentRunId }),
    ...(metadata.scheduledFor === undefined ? {} : { scheduledFor: metadata.scheduledFor }),
    ...(metadata.retryOfRunId === undefined ? {} : { retryOfRunId: metadata.retryOfRunId }),
    ...(number(value.attempt) === undefined ? {} : { attempt: number(value.attempt) }),
    ...(date(value.started_at ?? value.startedAt) === undefined
      ? {}
      : { startedAt: date(value.started_at ?? value.startedAt) }),
    ...(date(value.completed_at ?? value.completedAt) === undefined
      ? {}
      : { completedAt: date(value.completed_at ?? value.completedAt) }),
    ...(value.error === undefined
      ? {}
      : { error: { code: "INNGEST_RUN_FAILED", message: runErrorText(value.error) } }),
  };
  return (
    status === "completed" && output !== undefined
      ? { ...base, status: "completed", resultAvailability: "available", output: output as unknown }
      : base
  ) as RunSnapshot;
}

/** @experimental */
export function statusOf(value: unknown): RunSnapshot["status"] {
  const status = typeof value === "string" ? value.toLowerCase().replaceAll(" ", "-") : "unknown";
  if (status.includes("complete")) return "completed";
  if (status.includes("cancel")) return "cancelled";
  if (status.includes("fail")) return "failed";
  if (status.includes("sleep")) return "sleeping";
  if (status.includes("retry")) return "retrying";
  if (status.includes("delay")) return "delayed";
  if (status.includes("timeout")) return "timed-out";
  if (status.includes("run")) return "running";
  if (status.includes("queue") || status.includes("pending")) return "queued";
  return "unknown";
}

/** @experimental */
export function isAmbiguousInngestWrite(error: unknown): boolean {
  return (
    !wasNeverSent(error) &&
    !(error instanceof InngestApiRequestError && error.status >= 400 && error.status < 500)
  );
}

/** @experimental */
export function rememberInngestRecord(
  records: Map<string, InngestRunMetadata>,
  key: string,
  value: InngestRunMetadata,
): void {
  records.set(key, value);
  while (records.size > MAX_LOCAL_INDEX_ENTRIES) {
    const oldest = records.keys().next().value;
    if (typeof oldest !== "string") return;
    records.delete(oldest);
  }
}
