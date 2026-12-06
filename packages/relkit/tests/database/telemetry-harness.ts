/**
 * A span runtime for the database telemetry tests: it records every ended span's snapshot and
 * the bounded failure each span ended with, and runs work under a root span the way an
 * invocation does. The activation is the shared in-memory SQLite fixture, opened with the given
 * telemetry options.
 */
import { NodeSqliteDialect } from "@mikro-orm/sql";
import { Cause, Exit } from "effect";
import { createSpanId, createTraceId } from "../../src/contracts/index.js";
import {
  runInExecutionContext,
  SpanRuntime,
  spanSnapshot,
  startRootSpan,
} from "../../src/invocation/index.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import type { DatabaseTelemetryOptions } from "../../src/database/database-telemetry.types.js";
import { database } from "./fixtures.js";

/** A span as the tests read it. */
export interface SpanRecord {
  readonly name: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly attributes?: Record<string, unknown>;
  readonly events?: readonly { name: string; attributes: Record<string, unknown> }[];
}

/**
 * Opens the fixture service on in-memory SQLite with telemetry options.
 * @param telemetry - The telemetry options.
 * @returns The activation; the caller closes it.
 */
export async function openTraced(telemetry: DatabaseTelemetryOptions = {}) {
  const active = await activateDatabaseService(database, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => new NodeSqliteDialect(path),
    telemetry,
  });
  await active.createSchema();
  return active;
}

/**
 * Runs work under a root span and returns what the runtime recorded.
 * @param work - The work, run in the root span's execution context.
 * @param capture - Whether captures keep their content, as `development-redacted` does.
 * @returns The ended spans, the traced failure messages and the root span id.
 */
export async function traced(work: () => Promise<void>, capture = false) {
  const spans = new Map<string, SpanRecord>();
  const failures: string[] = [];
  const runtime = new SpanRuntime({
    ids: { next: (kind) => (kind === "trace" ? createTraceId() : createSpanId()) },
    observer: (event) => {
      const snapshot = spanSnapshot(event) as unknown as SpanRecord;
      spans.set(snapshot.spanId, snapshot);
      if (event.span.status._tag === "Ended" && Exit.isFailure(event.span.status.exit)) {
        const cause = Cause.squash(event.span.status.exit.cause);
        failures.push(cause instanceof Error ? cause.message : String(cause));
      }
    },
    capture: (value) =>
      capture && value !== undefined
        ? { bytes: 1, truncated: false, content: JSON.parse(JSON.stringify(value)) }
        : undefined,
  });
  const root = startRootSpan(runtime, "request", "server");
  await runInExecutionContext(
    { span: root, runtime, invocationId: "inv-1", functionId: "orders.list" },
    work,
  );
  runtime.close();
  return { spans: [...spans.values()], failures, rootId: root.spanId };
}
