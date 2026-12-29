/**
 * What a failed task hands to its jobs provider: the declared error under its own code, with a retry
 * hint only when the error's author wrote one. Providers read `retry` and `afterMs` from this value.
 */
import { expect, test } from "vitest";
import { DatabaseError } from "../../src/database/database-errors.js";
import { createTaskExecutor } from "../../src/engine/task-executor.js";
import { defineError, type ErrorDescriptorAny } from "../../src/functions/index.js";
import { readFailureDetail } from "../../src/invocation/index.js";
import { defineTask } from "../../src/jobs/index.js";
import { failureOf as jobErrorOf } from "../../src/providers-local/jobs/native-adapter-support.js";
import { s } from "../../src/schema/index.js";

const details = { id: "orders.locked", data: s.object({}), message: "The order is locked" };

/** Runs a task that throws `thrown` and returns what its executor rejects with. */
async function failureOf(thrown: () => Error, errors?: readonly ErrorDescriptorAny[]) {
  const task = defineTask({
    id: "orders.ship",
    version: "1",
    input: s.object({}),
    output: s.object({}),
    ...(errors === undefined ? {} : { errors }),
    handler: async () => {
      throw thrown();
    },
  });
  const run = {
    runId: "run-1",
    jobId: "ship",
    taskId: "orders.ship",
    taskVersion: "1",
    buildId: "build",
  };
  return createTaskExecutor({ tasks: { "orders.ship": task } })
    .execute(
      { ...run, input: { version: 1, kind: "json", value: {} } },
      { run, signal: new AbortController().signal },
    )
    .then(
      () => undefined,
      (error: unknown) => error as Record<string, unknown>,
    );
}

test.each([
  ["never", { retry: "never" }],
  ["later", { retry: "later" }],
  [
    { kind: "later", afterMs: 500 },
    { retry: "later", afterMs: 500 },
  ],
] as const)("keeps the hint of `retry: %j`", async (retry, hint) => {
  const Locked = defineError({ ...details, retry });
  const failure = await failureOf(() => new Locked({}), [Locked]);
  expect(failure).toMatchObject({ code: "orders.locked", kind: "application", ...hint });
});

test("leaves the hint out for an error without `retry`, and keeps its code and cause", async () => {
  const Locked = defineError(details);
  const thrown = new Locked({});
  const failure = await failureOf(() => thrown, [Locked]);
  expect(failure).toMatchObject({ code: "orders.locked", outcome: "declared-error" });
  expect(failure?.retry).toBeUndefined();
  expect(readFailureDetail(failure!)?.cause).toBe(thrown);
});

test("the descriptor of an error without `retry` still reads as `never`", () => {
  expect(defineError(details).retry).toBe("never");
});

test("an undeclared error stays an internal defect without a hint", async () => {
  const Locked = defineError({ ...details, retry: "never" });
  const failure = await failureOf(() => new Locked({}));
  expect(failure).toMatchObject({ code: "RELKIT_UNEXPECTED_DEFECT" });
  expect(failure?.retry).toBeUndefined();
});

test("a coded error keeps its record for the stored run, without what the driver quoted", async () => {
  const cause = new Error("duplicate key: values ('bob@example.com')");
  const message = "A Customer with this email exists.";
  const failure = await failureOf(
    () => new DatabaseError({ code: "RELKIT_DB_UNIQUE_VIOLATION", message, cause }),
  );
  const stored = jobErrorOf(failure);

  expect(stored).toMatchObject({
    code: "RELKIT_UNEXPECTED_DEFECT",
    failure: { code: "RELKIT_DB_UNIQUE_VIOLATION", message },
  });
  expect(JSON.stringify(stored)).not.toContain("bob@example.com");
});

test("an application's own error leaves no words in the stored run", async () => {
  const failure = await failureOf(() => new Error("bob@example.com"));

  expect(jobErrorOf(failure)).toEqual({
    code: "RELKIT_UNEXPECTED_DEFECT",
    message: "Unexpected internal error",
  });
});
