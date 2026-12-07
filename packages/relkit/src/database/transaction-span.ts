/**
 * The `relkit.database.transaction` span of an invocation's transaction. The transaction opens on
 * the first write and ends at the commit or the rollback, after the handler returned, so its span
 * cannot be a callback span: it is started on the span runtime when the transaction begins, under
 * the function that opened it (the parent of the write's own span) and from that write's start
 * time, and ended with
 * `relkit.database.outcome` set to `commit` or `rollback`. A failed commit ends it as a failure with
 * a bounded message. Outside a traced invocation there is no span.
 */
import { Clock, Context, Effect, Exit, Option } from "effect";
import { currentExecutionContext } from "../invocation/dispatcher-scope.js";
import { databaseSpanState } from "./database-telemetry.js";
import type { DatabaseTelemetry } from "./database-telemetry.types.js";

/** An open transaction span. */
export interface TransactionSpan {
  /**
   * Ends the span.
   * @param outcome - Whether the transaction committed or rolled back.
   * @param failed - Whether the commit failed, which rolled it back.
   * @returns Void.
   */
  readonly end: (outcome: "commit" | "rollback", failed?: boolean) => void;
}

/**
 * The current time in nanoseconds, from the same clock as the other spans.
 * @returns Nanoseconds since the epoch.
 */
function now(): bigint {
  return Effect.runSync(Clock.currentTimeNanos);
}

/**
 * Starts the transaction span under the active function, when there is a traced invocation.
 * @param telemetry - The service's telemetry, for the span's attributes.
 * @returns The span, or undefined.
 */
export function startTransactionSpan(telemetry?: DatabaseTelemetry): TransactionSpan | undefined {
  const context = currentExecutionContext();
  if (context === undefined || context.runtime.closed) return undefined;
  const active = context.span;
  // The first write's own span is active here; the transaction belongs to its function.
  const write =
    databaseSpanState(active) !== undefined && active._tag === "Span" ? active : undefined;
  const parent = write !== undefined && write.parent._tag === "Some" ? write.parent.value : active;
  // Starting with that write, the bar wraps every write of the transaction.
  const startTime = write?.status.startTime ?? now();
  const span = context.runtime.start(
    {
      name: "relkit.database.transaction",
      parent: Option.some(parent),
      annotations: Context.empty(),
      links: [],
      startTime,
      kind: "client",
      root: false,
      sampled: active.sampled,
    },
    telemetry === undefined
      ? {}
      : {
          "relkit.database.profile": telemetry.profile,
          "relkit.database.target": "primary",
          "db.system.name": telemetry.system,
          "db.namespace": telemetry.profile,
          "db.operation.name": "transaction",
        },
  );
  let ended = false;
  return Object.freeze({
    end: (outcome: "commit" | "rollback", failed = false) => {
      if (ended) return;
      ended = true;
      span.attribute("relkit.database.outcome", outcome);
      // A rollback after a failed handler is not an error of its own; a failed commit is.
      if (failed) {
        span.attribute("relkit.outcome", "provider-failure");
        span.attribute("error.type", "Error");
        span.attribute("error.message", "database.transaction failed: RELKIT_DB_COMMIT_FAILED");
      }
      span.end(
        now(),
        failed
          ? Exit.fail(new Error("database.transaction failed: RELKIT_DB_COMMIT_FAILED"))
          : Exit.void,
      );
    },
  });
}
