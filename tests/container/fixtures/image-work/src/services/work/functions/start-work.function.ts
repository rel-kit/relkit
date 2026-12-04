/** Triggers the record job and publishes the event, both with the caller's token. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import workStarted from "../events/work-started.event.js";
import recordWork from "../jobs/record-work.job.js";

export default defineFunction({
  id: "work.start",
  input: z.object({ token: z.string() }),
  output: z.object({ accepted: z.boolean() }),
  dependencies: { jobs: { recordWork }, events: { workStarted } },
  handler: async (input, context) => {
    const run = await context.jobs.recordWork.trigger(input);
    const published = await context.events.workStarted.publish(input);
    return { accepted: "runId" in run && published.accepted };
  },
});
