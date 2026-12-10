/**
 * A trigger made while the runtime holds submissions, as the generated server does inside a
 * database invocation: a task's own `trigger` through the ambient runtime is validated at once,
 * returns RelKit's run id at once without calling the provider, and is sent later with that id as
 * its run id and idempotency key; a caller's own idempotency key is the run id.
 */
import { expect, test } from "vitest";
import type { RunHandle } from "../../src/contracts/jobs.js";
import { uuidv7 } from "../../src/database/held-sends.js";
import type { JobsAdapterRuntime, NativeSubmission } from "../../src/jobs/adapter.ts";
import { JOBS_ADAPTER_PROTOCOL_VERSION } from "../../src/jobs/adapter.ts";
import { defineTask } from "../../src/jobs/define-task.ts";
import { createJobsRuntime, runInJobsRuntime } from "../../src/jobs/runtime.ts";
import { s as z } from "../../src/schema/index.js";

const task = defineTask({
  id: "orders.export",
  version: "1",
  input: z.object({ orderId: z.string() }),
  output: z.string(),
  handler: async () => "done",
});

const unused = async () => {
  throw new Error("unused");
};

/** A runtime whose provider records each native submission, and its held sends. */
function holding() {
  const native: NativeSubmission[] = [];
  const held: (() => Promise<RunHandle>)[] = [];
  const adapter = {
    kind: "jobs-adapter-runtime",
    protocolVersion: JOBS_ADAPTER_PROTOCOL_VERSION,
    capabilities: { service: "test", features: { submission: true } },
    submit: async (request: NativeSubmission) => {
      native.push(request);
      return {
        accepted: true,
        runId: request.runId ?? "native",
        jobId: request.jobId,
        taskId: request.taskId,
        taskVersion: request.taskVersion,
        acceptedAt: new Date().toISOString(),
      };
    },
    get: unused,
    list: unused,
    observe: unused,
    cancel: unused,
    close: async () => {},
  } as unknown as JobsAdapterRuntime;
  const runtime = createJobsRuntime({
    adapter,
    holdSubmission: (request) => {
      const id = request.idempotencyKey ?? uuidv7();
      return {
        id,
        hold: (handle, submit) => {
          held.push(submit);
          return Promise.resolve(handle);
        },
      };
    },
  });
  return { runtime, native, held };
}

test("a task's own trigger is held and returns RelKit's run id at once", async () => {
  const { runtime, native, held } = holding();
  const handle = await runInJobsRuntime(runtime, () => task.trigger({ orderId: "A1" }));
  expect(handle).toMatchObject({ accepted: true, taskId: "orders.export" });
  expect(handle.runId).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
  );
  expect(native).toHaveLength(0);
  // After the commit: the provider receives the same id as the run id and the idempotency key.
  const sent = await held[0]!();
  expect(native[0]).toMatchObject({ runId: handle.runId, idempotencyKey: handle.runId });
  expect(sent.runId).toBe(handle.runId);
});

test("invalid input fails at once and nothing is held", async () => {
  const { runtime, native, held } = holding();
  await expect(
    runInJobsRuntime(runtime, () => task.trigger({ orderId: 1 } as never)),
  ).rejects.toThrow();
  expect(held).toHaveLength(0);
  expect(native).toHaveLength(0);
});

test("a caller's idempotency key is the held run id", async () => {
  const { runtime, held, native } = holding();
  const handle = await runInJobsRuntime(runtime, () =>
    task.trigger({ orderId: "A2" }, { idempotencyKey: "order-A2" }),
  );
  expect(handle.runId).toBe("order-A2");
  await held[0]!();
  expect(native[0]).toMatchObject({ runId: "order-A2", idempotencyKey: "order-A2" });
});
