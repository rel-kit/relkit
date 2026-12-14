/** Schedules the cleanup task daily at midnight UTC with the established input and skip-misfire policy. */
import { defineJob } from "relkit/jobs";

export const cleanup = defineJob({
  name: "cleanupOrders",
  id: "orders.cleanup",
  task: "orders.cleanup",
  schedules: [
    {
      id: "dailyCleanup",
      cron: "0 0 * * *",
      timezone: "UTC",
      input: { before: "30 days ago" },
      misfire: "skip",
    },
  ],
});
