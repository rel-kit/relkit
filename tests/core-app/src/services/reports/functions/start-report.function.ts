/** Submits a report to the local jobs backend and answers with the accepted run. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import buildReport from "../jobs/build-report.job.js";

export default defineFunction({
  id: "reports.start",
  input: z.object({ name: z.string(), lines: z.array(z.string()), flaky: z.boolean() }),
  output: z.object({ runId: z.string() }),
  dependencies: { jobs: { buildReport } },
  handler: async (input, context) => {
    const run = await context.jobs.buildReport.trigger(input);
    if (!("runId" in run)) throw new Error("The run was not accepted.");
    return { runId: run.runId };
  },
});
