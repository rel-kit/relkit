/** Runs the record task on demand. */
import { defineJob } from "relkit/jobs";

export const recordJob = defineJob({
  id: "work.record-job",
  name: "recordWork",
  task: "work.record",
});
