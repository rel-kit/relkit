/** Prints one proof line per run, which the image test counts across containers. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";

export const record = defineTask({
  id: "record",
  version: "1",
  execution: "durable",
  input: z.object({ token: z.string() }),
  output: z.object({}),
  handler: async ({ token }) => {
    console.log(`relkit-proof job ${token}`);
    return {};
  },
});
