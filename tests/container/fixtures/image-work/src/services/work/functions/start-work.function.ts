/** Triggers the record job and publishes the event, both with the caller's token. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const start = defineFunction({
  id: "start",
  input: z.object({ token: z.string() }),
  output: z.object({ accepted: z.boolean() }),
  dependencies: { jobs: ["work.recordJob"], events: ["work.started"] },
  handler: async (input, context) => {
    const run = await context.jobs.work.recordJob.trigger(input);
    const published = await context.events.work.started.publish(input);
    return { accepted: "runId" in run && published.accepted };
  },
});
