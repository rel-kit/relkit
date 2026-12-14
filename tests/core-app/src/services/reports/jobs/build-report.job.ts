/** Runs the report task on the local jobs backend. */
import { defineJob } from "relkit/jobs";

export const buildJob = defineJob({
  id: "reports.build-job",
  name: "buildReport",
  task: "reports.build",
});
