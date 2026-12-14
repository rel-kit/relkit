/** Removes old orders every night: the task configures its own job, so it needs no job file. */
import { defineTask } from "relkit/jobs";
import { z } from "zod";

// #region task-job
export const cleanupOrders = defineTask({
  version: "1",
  input: z.object({ before: z.string() }),
  output: z.object({ removed: z.number().int().nonnegative() }),
  job: {
    schedules: [
      { id: "dailyCleanup", cron: "0 0 * * *", timezone: "UTC", input: { before: "30 days ago" } },
    ],
  },
  handler: async () => ({ removed: 0 }),
});
// #endregion task-job
