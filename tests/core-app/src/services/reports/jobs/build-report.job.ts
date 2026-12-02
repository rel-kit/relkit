/** Runs the report task on the local jobs backend. */
import { defineJob } from "relkit/jobs";
import buildReport from "../tasks/build-report.task.js";

export default defineJob({ id: "reports.build-job", name: "buildReport", task: buildReport });
