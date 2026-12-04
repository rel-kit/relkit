/** Owns the work job, its event and the scheduled tick; the event function is found by its file. */
import { defineService } from "relkit/services";
import workStarted from "./events/work-started.event.js";
import startWork from "./functions/start-work.function.js";
import recordWorkJob from "./jobs/record-work.job.js";
import tick from "./jobs/tick.job.js";
import recordWorkTask from "./tasks/record-work.task.js";
import tickTask from "./tasks/tick.task.js";

export default defineService({
  functions: { startWork },
  tasks: { recordWorkTask, tickTask },
  jobs: { recordWork: recordWorkJob, tick },
  events: { workStarted },
});
