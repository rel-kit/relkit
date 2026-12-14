/** POST /orders/export starts an export and answers 202 with the run ID. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: { target: "orders.startExport", successStatus: 202 },
});
