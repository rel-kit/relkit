/** A second job for the export task: it runs the export every night at midnight UTC. */
import { defineJob } from "relkit/jobs";

export const nightlyExport = defineJob({
  task: "orders.exportOrders",
  schedules: [
    {
      id: "nightly",
      cron: "0 0 * * *",
      timezone: "UTC",
      input: { since: "yesterday" },
      misfire: "skip",
    },
  ],
});
