/** Accepts a report and answers with the run's handle. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: { target: "reports.start", successStatus: 202 },
});
