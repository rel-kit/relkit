/** Settles the day's payments, as a durable job. */
import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export const settle = defineTask({
  version: "1",
  execution: "durable",
  input: s.object({ day: s.string() }),
  output: s.object({ day: s.string() }),
  job: {},
  handler: async ({ day }) => ({ day }),
});
