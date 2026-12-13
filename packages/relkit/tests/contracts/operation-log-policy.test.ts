import { expect, it } from "@effect/vitest";
import { Cause, Context, Data, Effect, Exit, Fiber, Logger, Metric, References } from "effect";
import { ExecutionSuccessLogs, observeExecution } from "../../src/contracts/operation.js";

it.effect("retains successful completion logs by default", () =>
  Effect.gen(function* () {
    const messages: string[] = [];
    const logger = Logger.make((event) => messages.push(String(event.message)));
    expect(
      yield* observeExecution("runtime", "policy.default", Effect.succeed(42)).pipe(
        Effect.provide(Logger.layer([logger])),
      ),
    ).toBe(42);
    expect(messages).toEqual(["Execution operation completed"]);
  }),
);

it.effect(
  "limits background success logs while retaining child metrics, failures and user logs",
  () =>
    Effect.gen(function* () {
      const registry: Metric.MetricRegistry = new Map();
      const records: { message: string; level: string }[] = [];
      const logger = Logger.make((event) => {
        records.push({ message: String(event.message), level: event.logLevel });
      });
      const failure = new Error("expected provider failure");
      const defect = new Error("provider defect");
      yield* Effect.gen(function* () {
        const child = yield* Effect.forkChild(
          observeExecution(
            "runtime",
            "policy.poll",
            Effect.logInfo("application message").pipe(Effect.as(42)),
          ),
        );
        expect(yield* Fiber.join(child)).toBe(42);
        const failed = yield* Effect.exit(
          observeExecution("runtime", "policy.failure", Effect.fail(failure)),
        );
        expect(Exit.isFailure(failed) && Cause.squash(failed.cause)).toBe(failure);
        const died = yield* Effect.exit(
          observeExecution("runtime", "policy.defect", Effect.die(defect)),
        );
        expect(Exit.isFailure(died) && Cause.squash(died.cause)).toBe(defect);
      }).pipe(
        Effect.provideService(ExecutionSuccessLogs, false),
        Effect.provideService(Metric.MetricRegistry, registry),
        Effect.provide(Logger.layer([logger])),
      );
      expect(records).toEqual([
        { message: "application message", level: "Info" },
        { message: "Execution operation failed", level: "Error" },
        { message: "Execution operation failed", level: "Error" },
      ]);
      const snapshots = [...registry.values()];
      const outcomes = snapshots.filter((entry) => entry.id === "relkit_execution_outcomes_total");
      expect(outcomes.map((entry) => entry.attributes?.outcome).sort()).toEqual([
        "defect",
        "failure",
        "success",
      ]);
      expect(outcomes.every((entry) => entry.hooks.get(Context.empty()).count === 1)).toBe(true);
      expect(
        snapshots.filter((entry) => entry.id === "relkit_execution_operations_total"),
      ).toHaveLength(3);
      expect(snapshots.filter((entry) => entry.id === "relkit_execution_duration_ms")).toHaveLength(
        3,
      );
      // A local override never changes the default of another invocation.
      expect(yield* ExecutionSuccessLogs).toBe(true);
    }),
);

it.effect("names the failure cause in failure logs without native messages", () =>
  Effect.gen(function* () {
    const records: Record<string, unknown>[] = [];
    const logger = Logger.make((event) => {
      records.push({ ...event.fiber.getRef(References.CurrentLogAnnotations) });
    });
    class ConnectionError extends Data.TaggedError("ConnectionError")<{
      readonly operation: string;
      readonly cause: Error;
    }> {}
    const native = Object.assign(new Error("connect ECONNREFUSED http://secret@127.0.0.1:3000"), {
      code: "ECONNREFUSED",
    });
    yield* Effect.exit(
      observeExecution(
        "inspector",
        "remote.request",
        Effect.fail(new ConnectionError({ operation: "remote.request", cause: native })),
      ).pipe(Effect.provide(Logger.layer([logger]))),
    );
    expect(records).toEqual([
      expect.objectContaining({
        operation: "remote.request",
        outcome: "failure",
        error: "ConnectionError",
        error_operation: "remote.request",
        error_code: "ECONNREFUSED",
      }),
    ]);
    expect(JSON.stringify(records)).not.toContain("secret");
  }),
);

it.effect("names the defect of a mixed cause and drops ID-shaped codes", () =>
  Effect.gen(function* () {
    const records: Record<string, unknown>[] = [];
    const logger = Logger.make((event) => {
      records.push({ ...event.fiber.getRef(References.CurrentLogAnnotations) });
    });
    class ConnectionError extends Data.TaggedError("ConnectionError")<{
      readonly operation: string;
      readonly code: string;
    }> {}
    const observe = (effect: Effect.Effect<never, unknown>) =>
      Effect.exit(
        observeExecution("inspector", "remote.request", effect).pipe(
          Effect.provide(Logger.layer([logger])),
        ),
      );
    yield* observe(
      Effect.fail(new ConnectionError({ operation: "path.stat", code: "ENOENT" })).pipe(
        Effect.ensuring(Effect.die(new TypeError("finalizer broke"))),
      ),
    );
    yield* observe(
      Effect.fail(
        Object.assign(new Error("lookup failed"), { code: "order_8f3a91", status: 4012 }),
      ),
    );
    // Effect elects the typed failure to a defect when the finalizer dies, so the first
    // defect is the operation's own failure and its constant-case code is kept.
    expect(records[0]).toMatchObject({
      outcome: "defect",
      error: "ConnectionError",
      error_operation: "path.stat",
      error_code: "ENOENT",
    });
    expect(records[1]).toMatchObject({ outcome: "failure", error: "Error" });
    expect(records[1]).not.toHaveProperty("error_code");
    expect(records[1]).not.toHaveProperty("error_status");
  }),
);
