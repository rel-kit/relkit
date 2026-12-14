/** Exports orders: a task, whose stored ID runs and schedules are keyed by. */
import { defineTask } from "relkit/jobs";
import { s } from "relkit/schema";

export const exportOrders = defineTask({
  version: "1",
  input: s.object({ since: s.string() }),
  output: s.number(),
  handler: () => 0,
});
