/**
 * Records each repository call, `database.query` and `transaction` as a `relkit.database.<op>`
 * span under the active function, with the fixed label set, the bounded attributes (profile,
 * entity, target and their OpenTelemetry `db.*` names) and the execution metrics of
 * `observeExecution`. The span sees neither the call's result nor a driver message: a failure is
 * traced as a bounded message and the caller still receives the original error. The statement
 * logger of `database-logger.ts` finds the call's state through the active span.
 *
 * The attributes of the database capabilities, which are part of the documented telemetry names:
 * - `relkit.database.entity`: the entity of a repository call or of a hook run.
 * - `relkit.database.target`: `primary` or `replica`, where the call's reads went.
 * - `relkit.database.target_reason`: why, one of `write-function`, `no-replica`, `eventual`,
 *   `no-token`, `caught-up` and `replica-behind`.
 * - `relkit.database.replica`: the replica that served the read, as `<entry>.replicas[<index>]`.
 * - `relkit.database.hook`: the hook name on a `relkit.database.hook` span, and `<Entity>.<hook>`
 *   on the span of a write whose hook failed.
 */
import { Context, Effect } from "effect";
import { ExecutionSuccessLogs, observeExecution } from "../contracts/operation-observer.js";
import type { ExecutionWorkload } from "../contracts/operation.types.js";
import { currentExecutionContext } from "../invocation/dispatcher-scope.js";
import { frameworkTrace } from "../invocation/public-trace.js";
import { currentNativeEffectContext } from "../runtime-effect/index.js";
import type {
  DatabaseCall,
  DatabaseTelemetry,
  DatabaseTelemetryOptions,
  DatabaseTelemetrySettings,
} from "./database-telemetry.types.js";
import type { DatabaseDialect } from "./session.types.js";

/** The labels a database span may carry; anything else is a custom method. */
const LABELS = new Set([
  "acquire",
  "close",
  "findOne",
  "findMany",
  "count",
  "findNearest",
  "insert",
  "update",
  "upsert",
  "delete",
  "transaction",
  "query",
  "migrate",
]);

/** Bulk methods and `findOneOrFail` share the label of their single-row method. */
const ALIASES: Readonly<Record<string, string>> = {
  findOneOrFail: "findOne",
  insertMany: "insert",
  updateMany: "update",
  deleteMany: "delete",
};

/** The defaults of `telemetry.database`. */
export const DATABASE_TELEMETRY_DEFAULTS: DatabaseTelemetrySettings = Object.freeze({
  statements: "text",
  slowQueryMs: 200,
  maxStatementsPerSpan: 50,
  longTransactionMs: 5_000,
});

/** What the statement logger keeps per database span. */
export interface DatabaseSpanState {
  /** The service's telemetry. */
  readonly telemetry: DatabaseTelemetry;
  /** The call's label, shown with its statements. */
  readonly label?: string;
  /** The entity of the call. */
  readonly entity?: string;
  /** Statements recorded on the span. */
  recorded: number;
  /** Statements past `maxStatementsPerSpan`. */
  dropped: number;
}

const spans = new WeakMap<object, DatabaseSpanState>();

/**
 * The state of the database span a statement runs under.
 * @param span - The active span.
 * @returns Its state, or undefined outside a database call.
 */
export function databaseSpanState(span: object): DatabaseSpanState | undefined {
  return spans.get(span);
}

/**
 * The telemetry of one service, with the defaults applied.
 * @param profile - The `database` entry key.
 * @param dialect - The entry's dialect.
 * @param options - The settings and sinks of the runtime.
 * @returns The frozen telemetry.
 */
export function databaseTelemetry(
  profile: string,
  dialect: DatabaseDialect,
  options: DatabaseTelemetryOptions = {},
): DatabaseTelemetry {
  return Object.freeze({
    profile,
    system: dialect === "postgres" ? "postgresql" : dialect === "mongo" ? "mongodb" : dialect,
    settings: Object.freeze({ ...DATABASE_TELEMETRY_DEFAULTS, ...options.settings }),
    instrumentation: options.instrumentation ?? Context.empty(),
    parameters: options.parameters === true,
    ...(options.log === undefined ? {} : { log: options.log }),
  });
}

/**
 * The label of a call: a built-in method's operation, or `extension` for a custom method.
 * @param call - The call.
 * @returns A label of the fixed set.
 */
export function databaseLabel(call: Pick<DatabaseCall, "method" | "builtIn">): string {
  const name = ALIASES[call.method] ?? call.method;
  return call.builtIn && LABELS.has(name) ? name : "extension";
}

/**
 * The bounded attributes of a database span.
 * @param telemetry - The service's telemetry.
 * @param label - The call's label.
 * @param entity - The call's entity.
 * @returns RelKit's attributes and their OpenTelemetry `db.*` names.
 */
function spanAttributes(telemetry: DatabaseTelemetry, label: string, entity?: string) {
  return {
    "relkit.database.profile": telemetry.profile,
    "relkit.database.target": "primary",
    "db.system.name": telemetry.system,
    "db.namespace": telemetry.profile,
    "db.operation.name": label,
    ...(entity === undefined
      ? {}
      : { "relkit.database.entity": entity, "db.collection.name": entity }),
  };
}

/**
 * The traced failure: the `RELKIT_DB_*` code when there is one, never a driver message.
 * @param label - The call's label.
 * @param cause - The original failure.
 * @returns A bounded error.
 */
function boundedFailure(label: string, cause: unknown): Error {
  const code = (cause as { code?: unknown } | null)?.code;
  return new Error(
    typeof code === "string" && /^RELKIT_DB_[A-Z_]{1,60}$/.test(code)
      ? `database.${label} failed: ${code}`
      : `database.${label} failed`,
  );
}

/**
 * Runs one database call under its span and execution metrics.
 * @typeParam Value - The call's result.
 * @param telemetry - The service's telemetry.
 * @param call - The method, the entity and the label.
 * @param run - The call.
 * @param workload - Counts from the result, such as `creates` or `rows`.
 * @returns The call's result.
 * @throws The call's original error.
 */
export async function observeDatabaseCall<Value>(
  telemetry: DatabaseTelemetry,
  call: DatabaseCall,
  run: () => Promise<Value>,
  workload?: (value: Value) => ExecutionWorkload,
): Promise<Value> {
  const label = databaseLabel(call);
  let result: { readonly value: Value } | undefined;
  let failure: { readonly cause: unknown } | undefined;
  const traced = () =>
    frameworkTrace.span(
      `relkit.database.${label}`,
      { kind: "client", attributes: spanAttributes(telemetry, label, call.entity) },
      async () => {
        const span = currentExecutionContext()?.span;
        const state: DatabaseSpanState = {
          telemetry,
          recorded: 0,
          dropped: 0,
          ...(call.label === undefined ? {} : { label: call.label }),
          ...(call.entity === undefined ? {} : { entity: call.entity }),
        };
        if (span !== undefined) spans.set(span, state);
        try {
          result = { value: await run() };
          const counts = workload?.(result.value) ?? {};
          for (const [key, count] of Object.entries(counts))
            frameworkTrace.setAttributes({ [`relkit.database.${key}`]: count });
        } catch (cause) {
          failure = { cause };
          const bounded = boundedFailure(label, cause);
          // Exporters and the Inspector read a span's status from these attributes, not its exit.
          frameworkTrace.setAttributes({
            "relkit.outcome": bounded.message.includes(": RELKIT_DB_")
              ? "provider-failure"
              : "defect",
            "error.type": "Error",
            "error.message": bounded.message,
          });
          throw bounded;
        } finally {
          if (label === "transaction")
            frameworkTrace.setAttributes({
              "relkit.database.outcome": failure === undefined ? "commit" : "rollback",
            });
          if (state.dropped > 0)
            frameworkTrace.setAttributes({ "relkit.database.statements.dropped": state.dropped });
        }
      },
    );
  // The workload is read when the call starts; change counts go on the span when it ends.
  const observed = observeExecution(
    "runtime",
    `database.${label}`,
    Effect.tryPromise({ try: traced, catch: (cause) => cause }),
    () => ({ operations: 1 }),
  );
  try {
    await Effect.runPromise(Effect.provideContext(observed, instrumentationOf(telemetry)));
  } catch (cause) {
    if (failure !== undefined) throw failure.cause;
    throw cause;
  }
  if (result === undefined) throw new TypeError("The database call did not complete");
  return result.value;
}

/**
 * The instrumentation of a call. A worker of the runtime polls without an invocation, and its own
 * setting decides whether a call that succeeds is logged; an invocation logs as it always did.
 */
function instrumentationOf({
  instrumentation,
}: DatabaseTelemetry): DatabaseTelemetry["instrumentation"] {
  const worker = currentExecutionContext() === undefined ? currentNativeEffectContext() : undefined;
  if (worker === undefined) return instrumentation;
  return Context.add(
    instrumentation,
    ExecutionSuccessLogs,
    Context.get(worker, ExecutionSuccessLogs),
  );
}
