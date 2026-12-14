/**
 * `context.fail` (design D11) at run time: a function, task or event function that lists an error by
 * name gets `fail`, which throws the declared error with its stored ID as the code. Data its schema
 * refuses is an invalid declared error, and the earlier forms keep working.
 */
import { describe, expect, test } from "vitest";
import { defineError, defineFunction, fail } from "../../src/app/index.js";
import { defineEventFunction } from "../../src/events/index.js";
import { defineTask } from "../../src/jobs/define-task.js";
import { s } from "../../src/schema/index.js";
import { createContext } from "../../src/engine/context.js";
import { invokeFunction, type InvocationTarget } from "../../src/engine/invoke.js";
import { materializeTaskContext } from "../../src/engine/task-context.js";

const missing = defineError({
  id: "orders.not-found",
  data: s.object({ orderId: s.string() }),
  message: "Order not found",
  http: { status: 404 },
});
const input = s.object({ orderId: s.string() });
const output = s.object({ ok: s.boolean() });

/** The failure an invocation rejects with, or undefined when it succeeds. */
async function failureOf(target: unknown, value: unknown, source?: "event-delivery") {
  try {
    await invokeFunction(target as InvocationTarget, value, source === undefined ? {} : { source });
    return undefined;
  } catch (error) {
    return error;
  }
}

describe("context.fail", () => {
  test("throws the declared error, whose code is the stored ID", async () => {
    const getOrder = defineFunction({
      id: "orders.get-order",
      input,
      output,
      errors: ["orders.notFound"],
      handler: async ({ orderId }, context) => context.fail("orders.notFound", { orderId }),
    });
    expect(await failureOf(getOrder, { orderId: "o-1" })).toMatchObject({
      kind: "application",
      id: "orders.not-found",
      status: 404,
      data: { orderId: "o-1" },
    });
  });

  test("raises the error without `return`, and the code after it does not run", async () => {
    let after = false;
    const getOrder = defineFunction({
      id: "orders.get-order-bare",
      input,
      output,
      errors: ["orders.notFound"],
      handler: async ({ orderId }, context) => {
        context.fail("orders.notFound", { orderId });
        after = true;
        return { ok: true };
      },
    });
    expect(await failureOf(getOrder, { orderId: "o-2" })).toMatchObject({
      id: "orders.not-found",
    });
    expect(after).toBe(false);
  });

  test("reports data the schema refuses as an invalid declared error, without the data", async () => {
    const getOrder = defineFunction({
      id: "orders.get-order-invalid",
      input,
      output,
      errors: ["orders.notFound"],
      handler: async (_input, context) =>
        context.fail("orders.notFound", { orderId: ["leaked-value"] } as never),
    });
    const error = await failureOf(getOrder, { orderId: "o-3" });
    expect(error).toMatchObject({ kind: "defect" });
    expect(JSON.stringify(error)).not.toContain("leaked-value");
  });

  test("keeps `new <error>(...)` and the `fail` helper working", async () => {
    const thrown = defineFunction({
      id: "orders.get-order-new",
      input,
      output,
      errors: [missing],
      handler: async ({ orderId }) => new missing({ orderId }),
    });
    const helper = defineFunction({
      id: "orders.get-order-helper",
      input,
      output,
      errors: [missing],
      handler: async ({ orderId }) => fail(missing, { orderId }),
    });
    for (const target of [thrown, helper])
      expect(await failureOf(target, { orderId: "o-4" })).toMatchObject({
        id: "orders.not-found",
        status: 404,
      });
  });

  test("is on an event function's context", async () => {
    const onPlaced = defineEventFunction({
      id: "orders.on-placed-fail",
      event: "orders.placed" as never,
      errors: ["orders.notFound"],
      handler: async (_input: unknown, context) => {
        context.fail("orders.notFound", { orderId: "o-5" });
      },
    });
    expect(await failureOf(onPlaced, { orderId: "o-5" }, "event-delivery")).toMatchObject({
      id: "orders.not-found",
    });
  });

  test("is on a task's context", async () => {
    const settle = defineTask({
      id: "orders.settle-fail",
      version: "1",
      input,
      output: s.number(),
      errors: ["orders.notFound"],
      handler: async ({ orderId }, context) => context.fail("orders.notFound", { orderId }),
    });
    const run = { runId: "r", jobId: "j", taskId: settle.id, taskVersion: "1", buildId: "b" };
    const context = (await materializeTaskContext({
      task: settle as never,
      binding: { run } as never,
      record: {} as never,
      signal: new AbortController().signal,
      env: {},
      time: {} as never,
    })) as unknown as { fail: (name: string, data: unknown) => never };
    expect(() => context.fail("orders.notFound", { orderId: "o-6" })).toThrow(
      expect.objectContaining({ id: "orders.not-found", data: { orderId: "o-6" } }),
    );
  });

  test("is absent without a listed name, and refuses a name the list does not hold", () => {
    const base = { signal: new AbortController().signal };
    expect("fail" in createContext(base, { ownerId: "orders.a", declaredErrors: [missing] })).toBe(
      false,
    );
    const context = createContext(base, {
      ownerId: "orders.b",
      declaredErrors: ["orders.notFound"],
    }) as typeof base & { fail: (name: string, data: unknown) => never };
    expect(() => context.fail("billing.declined", {})).toThrow(TypeError);
  });
});
