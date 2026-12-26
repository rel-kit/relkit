/** What Trigger.dev is told when a task throws: `catchError` turns a declared error's hint into a decision. */
import { expect, test } from "bun:test";
import { createTaskExecutor } from "relkit/engine";
import { defineError, type ErrorDescriptorAny } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { createTriggerTask } from "./src/runtime/task-binding.ts";

const details = { id: "billing.declined", data: s.object({}), message: "The card was declined" };

/** The parts of a Trigger.dev task that decide what happens after a throw. */
interface TaskConfig {
  readonly run: (payload: unknown, context: unknown) => Promise<unknown>;
  readonly catchError: (caught: { error: unknown; retryDelayInMs?: number }) => unknown;
}

/** Runs a task that throws `error`; `decide` asks its `catchError` as Trigger.dev does. */
async function failedRun(error: ErrorDescriptorAny, errors: readonly ErrorDescriptorAny[]) {
  const task = defineTask({
    id: "billing.charge",
    version: "1",
    input: s.object({}),
    output: s.object({}),
    errors,
    handler: async () => {
      throw error.create({});
    },
  });
  const config = createTriggerTask(
    { createTask: (options) => options },
    { id: "charge", jobId: "charge", taskId: "billing.charge", version: "1", buildId: "build" },
    createTaskExecutor({ tasks: { "billing.charge": task } }),
  ) as TaskConfig;
  const identity = {
    runId: "run-1",
    jobId: "charge",
    taskId: "billing.charge",
    taskVersion: "1",
    buildId: "build",
  };
  const failure = await config
    .run(
      { relkit: identity, input: { version: 1, kind: "json", value: {} } },
      { ctx: { run: { id: "run-1" }, attempt: { number: 1 } } },
    )
    .then(
      () => undefined,
      (thrown: unknown) => thrown,
    );
  const decide = (retryDelayInMs?: number) =>
    config.catchError({
      error: failure,
      ...(retryDelayInMs === undefined ? {} : { retryDelayInMs }),
    });
  return { failure, decide };
}

test("an explicit `never` skips the retry, and the run fails under the error's code", async () => {
  const Declined = defineError({ ...details, retry: "never" });
  const { failure, decide } = await failedRun(Declined, [Declined]);
  expect(failure).toMatchObject({ code: "billing.declined" });
  expect(decide(1_000)).toEqual({ skipRetrying: true });
});

test("`afterMs` is the shortest wait, and gives no try beyond `maxAttempts`", async () => {
  const Declined = defineError({ ...details, retry: { kind: "later", afterMs: 90_000 } });
  const { decide } = await failedRun(Declined, [Declined]);
  expect(decide(1_000)).toEqual({ retryDelayInMs: 90_000 });
  expect(decide(120_000)).toEqual({ retryDelayInMs: 120_000 });
  expect(decide()).toBeUndefined();
});

test("an error without `retry`, or one the task does not declare, follows the task", async () => {
  const Plain = defineError(details);
  const Never = defineError({ ...details, retry: "never" });
  const plain = await failedRun(Plain, [Plain]);
  const undeclared = await failedRun(Never, []);
  expect(plain.failure).toMatchObject({ code: "billing.declined" });
  expect(plain.decide(1_000)).toBeUndefined();
  expect(undeclared.failure).toMatchObject({ code: "RELKIT_UNEXPECTED_DEFECT" });
  expect(undeclared.decide(1_000)).toBeUndefined();
});
