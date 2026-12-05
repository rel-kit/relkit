/** Runs the record task on demand. */
import { defineJob } from "relkit/jobs";
import recordWork from "../tasks/record-work.task.js";

export default defineJob({ id: "work.record-job", name: "recordWork", task: recordWork });
