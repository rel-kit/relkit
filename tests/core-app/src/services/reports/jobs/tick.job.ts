/** Runs the tick task every second. */
import { defineJob } from "relkit/jobs";
import tick from "../tasks/tick.task.js";

export default defineJob({
  id: "reports.tick-job",
  name: "tick",
  task: tick,
  schedules: [{ id: "everySecond", every: "1 second", input: {} }],
});
