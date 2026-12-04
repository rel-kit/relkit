/** Runs the tick task every two seconds. */
import { defineJob } from "relkit/jobs";
import tick from "../tasks/tick.task.js";

export default defineJob({
  id: "work.tick-job",
  name: "tick",
  task: tick,
  schedules: [{ id: "everyTwoSeconds", every: "2 seconds", input: {} }],
});
