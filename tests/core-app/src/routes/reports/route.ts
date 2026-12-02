/** Accepts a report and answers with the run's handle. */
import { defineServiceRoutes } from "relkit/routes";
import reports from "@app/services/reports/service.js";

export default defineServiceRoutes(reports, {
  POST: { member: "startReport", successStatus: 202 },
});
