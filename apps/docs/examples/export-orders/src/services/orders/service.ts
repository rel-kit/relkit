/** Declares the orders service boundary and its public members. */
import { defineService } from "relkit/services";
import exportOrders from "./jobs/export-orders.job.js";
import exportOrdersTask from "./tasks/export-orders.task.js";
import health from "./functions/health.function.js";
import startExport from "./functions/start-export.function.js";

export default defineService({
  functions: { health, startExport },
  tasks: { exportOrdersTask },
  jobs: { exportOrders },
});
