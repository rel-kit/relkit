import { expect, test } from "vitest";
import { defineError } from "../../src/app/index.js";
import { s } from "../../src/schema/index.js";
import { Effect, Result } from "effect";
import {
  copyDependencies,
  copyDependenciesEffect,
  copyErrors,
  copyErrorsEffect,
  copyStreams,
  copyStreamsEffect,
  TaskValidationFailure,
} from "../../src/jobs/task-validation.ts";

test("task dependency declarations reject unsupported shapes before binding", () => {
  const valid = copyDependencies({ tasks: {}, jobs: {} });
  expect(valid).toEqual({ tasks: {}, jobs: {} });
  expect(Object.isFrozen(valid)).toBe(true);
  expect(Object.isFrozen(valid?.tasks)).toBe(true);

  const invalid = [
    null,
    { functions: { price: { ref: { kind: "task", id: "x" } } } },
    { unrecognized: {} },
    { tasks: null },
    { tasks: { "bad name": {} } },
    { tasks: { valid: {} } },
  ];
  for (const value of invalid) {
    const result = Effect.runSync(Effect.result(copyDependenciesEffect(value)));
    expect(Result.isFailure(result)).toBe(true);
    if (Result.isFailure(result)) expect(result.failure).toBeInstanceOf(TaskValidationFailure);
    expect(() => copyDependencies(value)).toThrow(TypeError);
  }
});

test("task dependencies in the list form are copied as names (design D3)", () => {
  const listed = copyDependencies({ cache: ["reports.results"], constants: ["reports.limits"] });
  expect(listed).toEqual({ cache: ["reports.results"], constants: ["reports.limits"] });
  expect(Object.isFrozen(listed)).toBe(true);
  expect(Object.isFrozen((listed as { cache: unknown }).cache)).toBe(true);
  for (const value of [
    { cache: ["reports.results"], jobs: {} },
    { cache: [""] },
    { cache: [1] },
    { constants: {} },
  ])
    expect(() => copyDependencies(value as never)).toThrow(TypeError);
});

test("task error and stream declarations keep validation in the Effect path", () => {
  expect(copyErrors(undefined)).toBeUndefined();
  expect(copyStreams(undefined)).toBeUndefined();
  expect(copyErrors([])).toEqual([]);
  expect(Object.isFrozen(copyErrors([]))).toBe(true);
  const streams = copyStreams({ updates: s.string() });
  expect(Object.keys(streams ?? {})).toEqual(["updates"]);
  expect(Object.isFrozen(streams)).toBe(true);

  for (const value of [null, [{}]]) {
    const result = Effect.runSync(Effect.result(copyErrorsEffect(value)));
    expect(Result.isFailure(result)).toBe(true);
    expect(() => copyErrors(value)).toThrow(TypeError);
  }
  for (const value of [null, { "bad name": s.string() }, { updates: {} }]) {
    const result = Effect.runSync(Effect.result(copyStreamsEffect(value)));
    expect(Result.isFailure(result)).toBe(true);
    expect(() => copyStreams(value)).toThrow(TypeError);
  }
});

test("task errors are unique by name: a descriptor and its name are one error (design D10)", () => {
  const notFound = defineError({
    id: "orders.not-found",
    data: s.object({ orderId: s.string() }),
    message: "Order not found",
  });
  expect(() => copyErrors([notFound, "orders.notFound"])).toThrow(
    "Task errors must have unique IDs",
  );
  expect(() => copyErrors(["orders.notFound", "orders.notFound"])).toThrow(TypeError);
  expect(copyErrors([notFound, "orders.declined"])).toEqual([notFound, "orders.declined"]);
});
