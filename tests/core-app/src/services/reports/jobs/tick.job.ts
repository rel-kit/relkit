/** Runs the tick task every second. */
import { defineJob } from "relkit/jobs";

export const tickJob = defineJob({
  id: "reports.tick-job",
  name: "tick",
  task: "reports.tick",
  schedules: [{ id: "everySecond", every: "1 second", input: {} }],
});
