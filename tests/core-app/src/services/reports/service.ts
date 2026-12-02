/** Owns the report job and the scheduled tick. */
import { defineService } from "relkit/services";
import getReport from "./functions/get-report.function.js";
import getTicks from "./functions/get-ticks.function.js";
import startReport from "./functions/start-report.function.js";
import buildReport from "./jobs/build-report.job.js";
import tick from "./jobs/tick.job.js";
import buildReportTask from "./tasks/build-report.task.js";
import tickTask from "./tasks/tick.task.js";

export default defineService({
  functions: { getReport, getTicks, startReport },
  tasks: { buildReportTask, tickTask },
  jobs: { buildReport, tick },
});
