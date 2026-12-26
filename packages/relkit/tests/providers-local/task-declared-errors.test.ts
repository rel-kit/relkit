/**
 * A task's declared errors on the local jobs provider, through the real task executor: an explicit
 * `retry` decides whether and when the run is tried again, while an error without one, and an error
 * the task does not declare, follow the task's own retry policy.
 */
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { executeTask } from "../../src/engine/task-executor.js";
import {
  defineError,
  type ErrorDescriptorAny,
  type ErrorRetryInput,
} from "../../src/functions/index.js";
import {
  createJobsRuntime,
  defineJob,
  defineTask,
  submitJob,
  type JobDescriptorAny,
  type JobsRuntime,
} from "../../src/jobs/index.js";
import type { JobsAdapterRuntime } from "../../src/jobs/adapter.js";
import { createLocalNativeJobProvider } from "../../src/providers-local/jobs/native-adapter.js";
import { s } from "../../src/schema/index.js";

let root: string;
let adapter: JobsAdapterRuntime;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "relkit-task-errors-"));
  adapter = createLocalNativeJobProvider(root, "default");
});

afterEach(async () => {
  await adapter.close?.();
  await rm(root, { recursive: true, force: true });
});

/** Declares the error a task throws; without `retry` the option is left out, not undefined. */
function chargeError(retry?: ErrorRetryInput) {
  return defineError({
    id: "billing.charge-failed",
    data: s.object({ orderId: s.string() }),
    message: "The charge failed",
    ...(retry === undefined ? {} : { retry }),
  });
}

/** A job whose task may run three times and always throws `raised`. */
function chargeJob(raised: ErrorDescriptorAny, errors: readonly (ErrorDescriptorAny | string)[]) {
  const task = defineTask({
    id: "billing.charge",
    version: "1",
    input: s.object({}),
    output: s.object({}),
    errors: errors as readonly ErrorDescriptorAny[],
    retry: { maxAttempts: 3, initialDelay: "1 millisecond", maxDelay: "1 millisecond" },
    handler: async () => {
      throw raised.create({ orderId: "o-1" });
    },
  });
  return defineJob({ name: "charge", task }) as JobDescriptorAny;
}

/** Submits the job, runs its first attempt as the generated server does, and reads the run. */
async function afterFirstAttempt(descriptor: JobDescriptorAny) {
  const runtime: JobsRuntime = createJobsRuntime({
    adapter,
    jobs: [descriptor],
    application: "app",
    environment: "test",
    service: "default",
    scope: "scope-a",
  });
  const handle = await submitJob(descriptor, {}, undefined, runtime);
  const context = runtime.operationContext({ signal: new AbortController().signal });
  const work = (await adapter.worker!.next(context))!;
  const tasks = new Map([[descriptor.task.id, descriptor.task]]);
  const failure = await executeTask(work.envelope, work.binding, { tasks }).then(
    () => undefined,
    (error: unknown) => error,
  );
  await adapter.worker!.fail(handle.runId, failure, context);
  const next = async () => (await adapter.worker!.next(context)) !== undefined;
  return { run: await adapter.get(handle.runId, context), next };
}

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

describe("an error the task declares", () => {
  test('ends the run at the first attempt with `retry: "never"`, under its own code', async () => {
    const error = chargeError("never");
    const { run, next } = await afterFirstAttempt(chargeJob(error, [error]));
    expect(run).toMatchObject({
      status: "failed",
      attempt: 1,
      error: { code: "billing.charge-failed", message: "The charge failed", retry: "never" },
    });
    expect(await next()).toBe(false);
  });

  test("ends the run when the task lists the error by name", async () => {
    const error = chargeError("never");
    const { run } = await afterFirstAttempt(chargeJob(error, ["billing.chargeFailed"]));
    expect(run).toMatchObject({ status: "failed", error: { code: "billing.charge-failed" } });
  });

  test("waits at least `afterMs`, past the delay of the task's policy", async () => {
    const error = chargeError({ kind: "later", afterMs: 60_000 });
    const { run, next } = await afterFirstAttempt(chargeJob(error, [error]));
    expect(run).toMatchObject({ status: "queued", attempt: 2 });
    await wait(50);
    expect(await next()).toBe(false);
  });

  test("follows the task's policy when it has no `retry`", async () => {
    const error = chargeError();
    const { run, next } = await afterFirstAttempt(chargeJob(error, [error]));
    expect(run).toMatchObject({ status: "queued", attempt: 2 });
    await wait(20);
    expect(await next()).toBe(true);
  });
});

test("an error the task does not declare follows the task's policy, even with `never`", async () => {
  const { run, next } = await afterFirstAttempt(chargeJob(chargeError("never"), []));
  expect(run).toMatchObject({ status: "queued", attempt: 2 });
  await wait(20);
  expect(await next()).toBe(true);
});
