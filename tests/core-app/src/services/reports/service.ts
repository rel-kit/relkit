/** Owns the report job and the scheduled tick. */
import { defineService } from "relkit/services";

export const reports = defineService({
  functions: ["reports.getReport", "reports.getTicks", "reports.start"],
  tasks: ["reports.build", "reports.tick"],
  jobs: ["reports.buildJob", "reports.tickJob"],
});
