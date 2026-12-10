/** Starts an order export in the background and returns the accepted run's ID. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import exportOrdersJob from "../jobs/export-orders.job.js";

const startExport = defineFunction({
  input: z.object({ orderIds: z.array(z.string().min(1)).min(1) }),
  output: z.object({ runId: z.string() }),
  dependencies: { jobs: { exportOrders: exportOrdersJob } },
  handler: async ({ orderIds }, context) => {
    const run = await context.jobs.exportOrders.trigger({ orderIds });
    return { runId: run.runId };
  },
});

export default startExport;
