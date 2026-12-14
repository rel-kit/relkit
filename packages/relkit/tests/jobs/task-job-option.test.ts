/**
 * The `job` option of `defineTask` (design D12): it is checked as `defineJob` checks the same
 * fields, stored frozen on the task for the compiler, and refuses fields a job file does not take.
 */
import { expect, test } from "vitest";
import { s } from "../../src/schema/index.js";
import { defineTask } from "../../src/jobs/index.ts";

const base = {
  id: "orders.cleanup",
  version: "1",
  input: s.object({ before: s.string() }),
  output: s.object({ removed: s.number() }),
  handler: async () => ({ removed: 0 }),
} as const;

test("stores schedules, admission, client and the connection as the job's service", () => {
  const task = defineTask({
    ...base,
    job: {
      schedules: [
        { id: "dailyCleanup", cron: "0 0 * * *", timezone: "UTC", input: { before: "x" } },
      ],
      admission: { pastAt: "reject" },
      client: { public: true, operations: ["trigger"] },
      connection: "jobs",
    },
  });
  const job = (task as unknown as { readonly job: Readonly<Record<string, unknown>> }).job;
  expect(job).toMatchObject({
    schedules: [{ id: "dailyCleanup", cron: "0 0 * * *" }],
    admission: { pastAt: "reject" },
    client: { public: true, operations: ["trigger"] },
    service: "jobs",
  });
  expect(Object.isFrozen(job)).toBe(true);
  expect(defineTask(base)).not.toHaveProperty("job");
});

test("refuses an invalid schedule, another field and a job that is not an object", () => {
  expect(() =>
    defineTask({
      ...base,
      job: { schedules: [{ id: "bad", cron: "* * *", timezone: "UTC", input: { before: "x" } }] },
    }),
  ).toThrow();
  expect(() => defineTask({ ...base, job: { name: "cleanup" } as never })).toThrow(
    /not a task job option/u,
  );
  expect(() => defineTask({ ...base, job: "daily" as never })).toThrow(/must be an object/u);
  expect(() => defineTask({ ...base, job: { connection: 1 } as never })).toThrow(/string/u);
});
