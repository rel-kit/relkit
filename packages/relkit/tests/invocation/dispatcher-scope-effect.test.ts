import { describe, expect, test } from "vitest";
import { Effect, Fiber, Layer, Metric } from "effect";
import {
  InvocationScopeStorage,
  currentExecutionContext,
  currentExecutionContextEffect,
  currentInvocationScope,
  currentInvocationScopeEffect,
  currentTaskAncestry,
  currentTaskAncestryEffect,
  runDetachedExecution,
  runDetachedExecutionEffect,
  runInExecutionContext,
  runInExecutionContextEffect,
  runInInvocationScopeEffect,
  runInTaskAncestryEffect,
  runInTaskAncestry,
} from "../../src/invocation/index.js";
import type { InvocationDispatchScope } from "../../src/invocation/index.js";

/** The invocation operation counts so far, which every observed operation raises. */
function observedScopeOperations() {
  return Effect.runSync(Metric.snapshot)
    .filter((metric) => metric.id === "relkit_invocation_operations_total")
    .map((metric) => [metric.attributes, metric.state]);
}

describe("Effect invocation scopes", () => {
  test("retains scope across an asynchronous callback and detaches on request", async () => {
    const ancestry = { runId: "run-1", taskId: "task-1" };
    const result = Effect.runSync(
      runInInvocationScopeEffect({ taskAncestry: ancestry }, async () => {
        await Promise.resolve();
        expect(currentTaskAncestry()).toEqual(ancestry);
        expect(currentInvocationScope()?.taskAncestry).toEqual(ancestry);
        return runDetachedExecution(() => currentTaskAncestry());
      }),
    );
    expect(await result).toBeUndefined();
    expect(currentInvocationScope()).toBeUndefined();
  });

  test("exposes current, ancestry, execution, and detached Effect operations", () => {
    const ancestry = { runId: "run-1", taskId: "task-1" };
    const context = { span: {} as never, runtime: {} as never };
    const program = Effect.gen(function* () {
      expect(yield* currentInvocationScopeEffect()).toBeUndefined();
      expect(yield* currentExecutionContextEffect()).toBeUndefined();
      expect(yield* currentTaskAncestryEffect()).toBeUndefined();
      expect(yield* runInTaskAncestryEffect(ancestry, () => currentTaskAncestry())).toEqual(
        ancestry,
      );
      expect(yield* runInExecutionContextEffect(context, () => currentExecutionContext())).toEqual(
        context,
      );
      return yield* runDetachedExecutionEffect(() => currentExecutionContext());
    });
    expect(Effect.runSync(program)).toBeUndefined();
    expect(runInTaskAncestry(ancestry, () => currentTaskAncestry())).toEqual(ancestry);
  });

  test("the tracer's synchronous reads and runs start no observed operation", () => {
    const context = { span: {} as never, runtime: {} as never };
    const before = observedScopeOperations();
    expect(runInExecutionContext(context, () => currentExecutionContext())).toEqual(context);
    expect(observedScopeOperations()).toEqual(before);
    Effect.runSync(currentExecutionContextEffect());
    expect(observedScopeOperations()).not.toEqual(before);
  });

  test("a synchronous run keeps the caller's fiber, or none", () => {
    const context = { span: {} as never, runtime: {} as never };
    expect(runInExecutionContext(context, () => Fiber.getCurrent())).toBeUndefined();
    const same = Effect.withFiber((fiber) =>
      Effect.sync(() => runInExecutionContext(context, () => Fiber.getCurrent()) === fiber),
    );
    expect(Effect.runSync(same)).toBe(true);
  });

  test("substitutes the scope carrier with a deterministic Layer", () => {
    const seen: InvocationDispatchScope[] = [];
    const initial: InvocationDispatchScope = { taskAncestry: { runId: "run", taskId: "task" } };
    const layer = Layer.succeed(InvocationScopeStorage, {
      current: () => initial,
      run: <A>(scope: InvocationDispatchScope, callback: () => A): A => {
        seen.push(scope);
        return callback();
      },
    });
    const program = Effect.gen(function* () {
      expect(yield* currentInvocationScopeEffect()).toBe(initial);
      return yield* runInInvocationScopeEffect({}, () => "done");
    });
    expect(Effect.runSync(Effect.provide(program, layer))).toBe("done");
    expect(seen).toEqual([{}]);
  });
});
