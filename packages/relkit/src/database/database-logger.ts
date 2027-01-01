/**
 * The MikroORM logger of a database service. MikroORM calls `logQuery` once per statement with
 * its text, its parameters apart, and its duration; this logger records the text as a `db.statement`
 * event on the active database span (up to `maxStatementsPerSpan`, the rest counted as dropped),
 * writes a `warn` record for a statement at least `slowQueryMs` slow, and reports a statement
 * shape one invocation repeats past {@link REPEATED_STATEMENT_LIMIT}. Parameter values are never
 * read: `development-redacted` mode records their types only. Every namespace, `query-params`
 * included, reports disabled whatever MikroORM's debug mode says, because MikroORM writes the
 * parameter values into the statement text while that namespace is on.
 */
import type { LogContext, Logger } from "@mikro-orm/core";
import { Option, type Tracer } from "effect";
import { currentExecutionContext } from "../invocation/dispatcher-scope.js";
import type { ExecutionContext } from "../invocation/execution-context.types.js";
import { frameworkTrace } from "../invocation/public-trace.js";
import { databaseSpanState } from "./database-telemetry.js";
import type { DatabaseTelemetry } from "./database-telemetry.types.js";

/** Past this many runs of one statement shape in one invocation, a diagnostic fires once. */
export const REPEATED_STATEMENT_LIMIT = 10;

/** The longest statement text recorded, in characters. */
const MAX_TEXT = 2_000;

/** Transaction control, which repeats by design and is not an N+1 shape. */
const CONTROL = /^\s*(begin|commit|rollback|savepoint|release|start transaction|pragma)\b/i;

/** Statement shapes by the span of their invocation, so they go when that span does. */
const shapes = new WeakMap<Tracer.AnySpan, Map<string, number>>();

/**
 * The type of one parameter, never its value.
 * @param value - A bound parameter.
 * @returns Its type name.
 */
function parameterType(value: unknown): string {
  if (value === null) return "null";
  if (value instanceof Date) return "date";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

/**
 * The span one invocation's statements are counted under. The span runtime lives as long as the
 * server, so a count kept under it would stay after the invocation ended.
 * @param execution - The active execution context.
 * @returns The outermost span with the invocation's ID, for a cache or email call inside it opens a
 * span with the same ID; or the outermost span of all where none has it, as in a raw route.
 */
function countedUnder({ span, invocationId }: ExecutionContext): Tracer.AnySpan {
  let current = span;
  let owner: Tracer.AnySpan | undefined;

  while (current._tag === "Span") {
    if (
      invocationId !== undefined &&
      current.attributes.get("relkit.invocation.id") === invocationId
    )
      owner = current;
    if (Option.isNone(current.parent)) break;
    current = current.parent.value;
  }

  return owner ?? current;
}

/**
 * Counts one run of a statement shape and reports the shape once past the limit.
 * @param telemetry - The service's telemetry.
 * @param execution - The active execution context.
 * @param text - The statement text.
 * @returns Void.
 */
function countShape(telemetry: DatabaseTelemetry, execution: ExecutionContext, text: string) {
  if (CONTROL.test(text)) return;

  const owner = countedUnder(execution);
  const counts = shapes.get(owner) ?? new Map<string, number>();
  shapes.set(owner, counts);
  const seen = (counts.get(text) ?? 0) + 1;
  counts.set(text, seen);
  if (seen !== REPEATED_STATEMENT_LIMIT + 1) return;
  const functionId = execution.functionId ?? "An invocation";
  telemetry.log?.({
    level: "warn",
    message: `${functionId} ran the same statement more than ${REPEATED_STATEMENT_LIMIT} times; load the rows in one query (populate or $in): ${text}`,
    fields: {
      code: "RELKIT_DB_REPEATED_STATEMENT",
      functionId,
      statement: text,
      traceId: execution.span.traceId,
    },
  });
}

/**
 * Records one statement.
 * @param telemetry - The service's telemetry.
 * @param context - MikroORM's log context of the statement.
 * @returns Void.
 */
function recordStatement(telemetry: DatabaseTelemetry, context: LogContext): void {
  const text = String(context.query ?? "").slice(0, MAX_TEXT);
  const took = typeof context.took === "number" ? context.took : 0;
  const execution = currentExecutionContext();
  const state = execution === undefined ? undefined : databaseSpanState(execution.span);
  if (took >= telemetry.settings.slowQueryMs)
    telemetry.log?.({
      level: "warn",
      message: `Slow statement on ${telemetry.profile}: ${took} ms: ${text}`,
      fields: {
        code: "RELKIT_DB_SLOW_QUERY",
        profile: telemetry.profile,
        tookMs: took,
        statement: text,
        ...(state?.entity === undefined ? {} : { entity: state.entity }),
        ...(execution === undefined
          ? {}
          : { traceId: execution.span.traceId, spanId: execution.span.spanId }),
      },
    });
  if (execution === undefined) return;
  countShape(telemetry, execution, text);
  if (state === undefined || telemetry.settings.statements === "off") return;
  if (state.recorded >= telemetry.settings.maxStatementsPerSpan) {
    state.dropped += 1;
    return;
  }
  state.recorded += 1;
  frameworkTrace.event("db.statement", {
    "db.query.text": text,
    "relkit.database.duration_ms": took,
    "relkit.database.target": "primary",
    ...(state.label === undefined ? {} : { "relkit.database.label": state.label }),
    ...(context.level === "error" ? { "relkit.database.failed": true } : {}),
    ...(telemetry.parameters && Array.isArray(context.params)
      ? { "db.query.parameters": context.params.map(parameterType).join(", ").slice(0, 500) }
      : {}),
  });
}

/**
 * The logger of one database service.
 * @param telemetry - The service's telemetry.
 * @returns A MikroORM logger that records statements and prints nothing.
 */
export function databaseLogger(telemetry: DatabaseTelemetry): Logger {
  return Object.freeze({
    log: () => {},
    error: () => {},
    warn: () => {},
    // MikroORM's debug mode never reaches this logger's namespaces.
    setDebugMode: () => {},
    isEnabled: () => false,
    logQuery: (context: LogContext) => {
      // Telemetry must never fail the statement it observes.
      try {
        recordStatement(telemetry, context);
      } catch {
        return;
      }
    },
  });
}
