/** The one record of a job attempt or an event delivery that failed, which no request reports. */
import { expect, test } from "vitest";
import { createObservabilityCollector } from "../../src/observability/index.js";
import {
  recordEventFailures,
  recordTaskFailures,
  type BackgroundFailureOptions,
} from "../../src/runtime-hono/background-failure.js";

const REFUSED = "no such customer ada@example.com";

const plan = {
  functions: [{ id: "orders.onPaid", source: { file: "src/orders/on-paid.function.ts" } }],
  tasks: [{ id: "orders.ship", source: { file: "src/orders/ship.task.ts" } }],
} as unknown as BackgroundFailureOptions["plan"];

function failing(mode: "development" | "production", error: unknown = new Error(REFUSED)) {
  const collector = createObservabilityCollector();
  const options = () => ({ plan, observability: collector, responseMapping: { mode } });
  const refuse = async () => Promise.reject(error);

  return {
    logs: () => collector.read().filter(({ signal }) => signal === "log"),
    runTask: (isSuspension?: (value: unknown) => boolean) =>
      recordTaskFailures({ execute: refuse } as never, options).execute(
        { taskId: "orders.ship", jobId: "orders.shipping", runId: "run-7", attempt: 2 } as never,
        { run: {}, isSuspension } as never,
      ),
    deliver: () =>
      recordEventFailures({ invoke: refuse } as never, options).invoke({
        functionId: "orders.onPaid",
        trigger: { event: { id: "orders.paid", instanceId: "evt-1" }, delivery: { attempt: 3 } },
      } as never),
  };
}

test("a failed job attempt is one record with the reason, the run and the task's file", async () => {
  const { logs, runTask } = failing("development");

  await expect(runTask()).rejects.toThrow(REFUSED);
  expect(logs()).toHaveLength(1);
  expect(logs()[0]).toMatchObject({
    level: "error",
    component: "job",
    message: expect.stringMatching(/^Job attempt failed: .*no such customer/u),
    fields: { "relkit.job.id": "orders.shipping", "relkit.run.id": "run-7", "relkit.attempt": 2 },
  });
  expect(JSON.stringify(logs())).toContain("src/orders/ship.task.ts");
});

test("a failed event delivery is one record with the event and the function's file", async () => {
  const { logs, deliver } = failing("development");

  await expect(deliver()).rejects.toThrow(REFUSED);
  expect(logs()).toHaveLength(1);
  expect(logs()[0]).toMatchObject({
    component: "event",
    message: expect.stringMatching(/^Event delivery failed: /u),
    fields: { "relkit.event.id": "orders.paid", "relkit.attempt": 3 },
  });
  expect(JSON.stringify(logs())).toContain("src/orders/on-paid.function.ts");
});

test("production records the run and no word of the error", async () => {
  const { logs, runTask } = failing("production");

  await expect(runTask()).rejects.toThrow(REFUSED);
  expect(logs()).toHaveLength(1);
  expect(JSON.stringify(logs())).toContain("run-7");
  expect(JSON.stringify(logs())).not.toContain("ada@example.com");
});

test("a task that only sleeps writes nothing", async () => {
  const { logs, runTask } = failing("development");

  await expect(runTask(() => true)).rejects.toThrow(REFUSED);
  expect(logs()).toEqual([]);
});
