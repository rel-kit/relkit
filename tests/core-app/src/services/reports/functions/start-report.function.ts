/** Submits a report to the local jobs backend and answers with the accepted run. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const start = defineFunction({
  id: "start",
  input: z.object({ name: z.string(), lines: z.array(z.string()), flaky: z.boolean() }),
  output: z.object({ runId: z.string() }),
  dependencies: { jobs: ["reports.buildJob"] },
  handler: async (input, context) => {
    const run = await context.jobs.reports.buildJob.trigger(input);
    if (!("runId" in run)) throw new Error("The run was not accepted.");
    return { runId: run.runId };
  },
});
