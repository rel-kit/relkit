/** Prints the occurrence each scheduled run belongs to. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";

export default defineTask({
  id: "work.tick",
  version: "1",
  execution: "durable",
  input: z.object({}),
  output: z.object({}),
  handler: async (_input, context) => {
    console.log(`relkit-proof schedule ${context.run.scheduledFor ?? "unscheduled"}`);
    return {};
  },
});
