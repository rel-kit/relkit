/** The Postgres retry decision for what the real task executor rejects with when a task throws. */
import { expect, test } from "bun:test";
import { createTaskExecutor } from "relkit/engine";
import { defineError, type ErrorDescriptorAny, type ErrorRetryInput } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { failureOf, retryDelay } from "../src/runtime/jobs-retry-policy.js";
import { threeAttempts } from "./jobs-fixtures.js";

const details = { id: "billing.declined", data: s.object({}), message: "The card was declined" };

/** Runs a task that throws `error` and returns its stored failure and the delay of the next try. */
async function decisionFor(error: ErrorDescriptorAny, errors: readonly ErrorDescriptorAny[]) {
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
  const run = {
    runId: "run-1",
    jobId: "charge",
    taskId: "billing.charge",
    taskVersion: "1",
    buildId: "build",
  };
  const thrown = await createTaskExecutor({ tasks: { "billing.charge": task } })
    .execute(
      { ...run, input: { version: 1, kind: "json", value: {} } },
      { run, signal: new AbortController().signal },
    )
    .then(
      () => undefined,
      (failure: object) => failure,
    );
  const failure = failureOf(thrown);
  return { code: failure.code, delay: retryDelay(threeAttempts, 1, failure) };
}

const declared = (retry?: ErrorRetryInput) => {
  const error = defineError({ ...details, ...(retry === undefined ? {} : { retry }) });
  return decisionFor(error, [error]);
};

test("a declared error's explicit `retry` decides; without one the policy does", async () => {
  expect(await declared("never")).toEqual({ code: "billing.declined", delay: undefined });
  expect(await declared({ kind: "later", afterMs: 500 })).toEqual({
    code: "billing.declined",
    delay: 500,
  });
  expect(await declared()).toEqual({ code: "billing.declined", delay: 10 });
});

test("an error the task does not declare is retried by the policy", async () => {
  expect(await decisionFor(defineError({ ...details, retry: "never" }), [])).toEqual({
    code: "RELKIT_UNEXPECTED_DEFECT",
    delay: 10,
  });
});
