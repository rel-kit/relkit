/** Runs the tick task every two seconds. */
import { defineJob } from "relkit/jobs";

export const tickJob = defineJob({
  id: "work.tick-job",
  name: "tick",
  task: "work.tick",
  schedules: [{ id: "everyTwoSeconds", every: "2 seconds", input: {} }],
});
