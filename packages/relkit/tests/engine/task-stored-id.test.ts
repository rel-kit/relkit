/**
 * A task's stored ID in the executor (design D1): a name-form task's `id` is its word, and the
 * manifest binds it to `<service>.<word>`. The envelope check, the context's list dependencies, the
 * invocation target and the lifecycle all use the stored ID; a 1.x task whose `id` is already
 * dotted gets the same values it always did.
 */
import { describe, expect, test, vi } from "vitest";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { defineTask, encodeJobWire, type TaskDescriptorAny } from "../../src/jobs/index.js";
import { s } from "../../src/schema/index.js";
import type { InvocationTarget } from "../../src/engine/index.js";
import type { InvokeOptions } from "../../src/engine/invoke-types.js";
import { createTaskExecutor } from "../../src/engine/task-executor.js";
import { assertEnvelope } from "../../src/engine/task-executor-support.js";

const seen = vi.hoisted(() => [] as { targetId: string; lifecycleTaskId?: string }[]);

vi.mock("../../src/engine/invoke.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../src/engine/invoke.js")>();
  return {
    ...original,
    invokeEffect: (options: InvokeOptions<never, never, never>, onSuspension?: () => void) => {
      seen.push({
        targetId: options.target?.id ?? "",
        ...(options.taskLifecycle?.taskId === undefined
          ? {}
          : { lifecycleTaskId: options.taskLifecycle.taskId }),
      });
      return original.invokeEffect(options, onSuspension);
    },
  };
});

const amount = s.object({ cents: s.number() });
const lookup: InvocationTarget & { readonly kind: "function" } = {
  kind: "function",
  id: "orders.lookup",
  input: amount,
  output: amount,
  handler: (input) => ({ cents: (input as { cents: number }).cents * 2 }),
};
bindDescriptorIdentity(lookup, "orders.lookup");

/** Runs a task through the native executor under the given stored ID. */
async function execute(task: TaskDescriptorAny, storedId: string, input: unknown) {
  const envelope = {
    runId: `run.${storedId}`,
    jobId: "orders.job",
    taskId: storedId,
    taskVersion: task.version,
    buildId: "build.test",
    input: encodeJobWire(input),
  };
  seen.length = 0;
  const executor = createTaskExecutor({ tasks: { [storedId]: task } });
  return executor.execute(envelope, { run: envelope, signal: new AbortController().signal });
}

describe("a task's stored ID", () => {
  test("a list-form task with a one-word id resolves its own service and runs as the stored ID", async () => {
    const exportOrders = defineTask({
      id: "exportOrders",
      version: "1",
      input: amount,
      output: s.array(s.string()),
      dependencies: { functions: ["orders"] } as never,
      // The own-service entry gives every other function of `orders`; calling one needs a registry.
      handler: async (_input, context) =>
        Object.keys((context as never as { functions: { orders: object } }).functions.orders),
    });
    bindDescriptorIdentity(exportOrders, "orders.exportOrders");
    expect(await execute(exportOrders, "orders.exportOrders", { cents: 2 })).toEqual(["lookup"]);
    expect(seen).toEqual([
      { targetId: "task.orders.exportOrders", lifecycleTaskId: "orders.exportOrders" },
    ]);
  });

  test("a 1.x task with a dotted id keeps the same target and lifecycle IDs", async () => {
    const legacy = defineTask({
      id: "orders.legacy-export",
      version: "1",
      input: s.number(),
      output: s.number(),
      handler: async (input) => input + 1,
    });
    expect(await execute(legacy, "orders.legacy-export", 1)).toBe(2);
    expect(seen).toEqual([
      { targetId: "task.orders.legacy-export", lifecycleTaskId: "orders.legacy-export" },
    ]);
  });

  test("the envelope check passes the stored ID and refuses the word", async () => {
    const settle = defineTask({
      id: "settle",
      version: "1",
      input: s.number(),
      output: s.number(),
      handler: async (input) => input,
    });
    bindDescriptorIdentity(settle, "orders.settle");
    const envelope = (taskId: string) => ({
      runId: "run.settle",
      jobId: "orders.job",
      taskId,
      taskVersion: "1",
      buildId: "build.test",
      input: encodeJobWire(1),
    });
    const binding = (taskId: string) => ({
      run: envelope(taskId),
      signal: new AbortController().signal,
    });
    await expect(
      assertEnvelope(settle, envelope("orders.settle"), binding("orders.settle")),
    ).resolves.toBeUndefined();
    await expect(assertEnvelope(settle, envelope("settle"), binding("settle"))).rejects.toThrow(
      "Native task envelope does not match the verified execution binding",
    );
  });
});
