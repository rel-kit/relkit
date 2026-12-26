/** What Inngest is told when a task throws: its retry errors carry the hint of a declared error. */
import { expect, test } from "bun:test";
import { NonRetriableError, RetryAfterError } from "inngest";
import { createTaskExecutor } from "relkit/engine";
import { defineError, type ErrorDescriptorAny } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { createInngestFunction } from "./src/runtime/task-binding.ts";

const details = { id: "billing.declined", data: s.object({}), message: "The card was declined" };

/** Runs a task that throws `error` through the Inngest function and returns what Inngest catches. */
async function thrownToInngest(
  error: ErrorDescriptorAny,
  errors: readonly ErrorDescriptorAny[],
  attempt = 0,
) {
  let handler: ((context: unknown) => Promise<unknown>) | undefined;
  const client = {
    createFunction: (_config: unknown, value: (context: unknown) => Promise<unknown>) => {
      handler = value;
      return {};
    },
  } as never;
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
  const identity = {
    jobId: "charge",
    taskId: "billing.charge",
    taskVersion: "1",
    buildId: "build",
  };
  createInngestFunction(
    client,
    { functionId: "charge", eventName: "charge", version: "1", ...identity },
    createTaskExecutor({ tasks: { "billing.charge": task } }),
  );
  return handler!({
    runId: "run-1",
    attempt,
    event: {
      id: "event-1",
      name: "charge",
      data: { relkit: identity, input: { version: 1, kind: "json", value: {} } },
    },
    step: {},
  }).then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
}

test("an explicit `never` ends the run and keeps the failure as the cause", async () => {
  const Declined = defineError({ ...details, retry: "never" });
  const thrown = await thrownToInngest(Declined, [Declined]);
  expect(thrown).toBeInstanceOf(NonRetriableError);
  expect(thrown).toMatchObject({
    message: "The card was declined",
    cause: { code: "billing.declined" },
  });
});

test("`afterMs` is the wait before the next try", async () => {
  const Declined = defineError({ ...details, retry: { kind: "later", afterMs: 90_000 } });
  const thrown = await thrownToInngest(Declined, [Declined]);
  expect(thrown).toBeInstanceOf(RetryAfterError);
  expect(thrown).toMatchObject({ retryAfter: "90", cause: { code: "billing.declined" } });
});

test("`afterMs` does not shorten the wait of the task's policy", async () => {
  const Declined = defineError({ ...details, retry: { kind: "later", afterMs: 500 } });
  const waits = [];
  for (const attempt of [0, 3, 9]) waits.push(await thrownToInngest(Declined, [Declined], attempt));
  expect(waits).toMatchObject([{ retryAfter: "1" }, { retryAfter: "8" }, { retryAfter: "30" }]);
});

test("an error without `retry`, or one the task does not declare, follows the function", async () => {
  const Plain = defineError(details);
  const Never = defineError({ ...details, retry: "never" });
  const [plain, undeclared] = [
    await thrownToInngest(Plain, [Plain]),
    await thrownToInngest(Never, []),
  ];
  expect(plain).toMatchObject({ code: "billing.declined" });
  expect(undeclared).toMatchObject({ code: "RELKIT_UNEXPECTED_DEFECT" });
  for (const thrown of [plain, undeclared]) {
    expect(thrown).not.toBeInstanceOf(NonRetriableError);
    expect(thrown).not.toBeInstanceOf(RetryAfterError);
  }
});
