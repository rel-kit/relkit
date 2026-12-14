/** A task's `job` option (design D12) is typed by the task: a schedule's input is the task's input. */
import { defineJob, defineTask } from "relkit/jobs";
import { s } from "relkit/schema";

const base = {
  version: "1",
  input: s.object({ before: s.string() }),
  output: s.object({ removed: s.number() }),
  handler: async () => ({ removed: 0 }),
} as const;

defineTask({
  ...base,
  job: {
    schedules: [{ id: "dailyCleanup", cron: "0 0 * * *", timezone: "UTC", input: { before: "x" } }],
    admission: { idempotency: { key: "before" } },
    client: { public: true, operations: ["trigger"] },
    connection: "jobs",
  },
});

defineTask({
  ...base,
  job: {
    // @ts-expect-error A schedule's input is the task's input.
    schedules: [{ id: "dailyCleanup", cron: "0 0 * * *", input: { after: "x" } }],
  },
});

// A job's `name` defaults to its word, so it may be left out.
const cleanup = defineTask({ ...base, id: "orders.cleanup" });
const nightly = defineJob({ id: "orders.nightly-cleanup", task: cleanup });
const nightlyName: string = nightly.name;
void nightlyName;
// @ts-expect-error A declared name still follows the job name grammar.
defineJob({ name: "Nightly", task: cleanup });
