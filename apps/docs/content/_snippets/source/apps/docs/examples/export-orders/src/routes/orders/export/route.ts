/** POST /orders/export starts an export and answers 202 with the run ID. */
import { defineServiceRoutes } from "relkit/routes";
import orders from "../../../services/orders/service.js";

export default defineServiceRoutes(orders, {
  POST: { member: "startExport", successStatus: 202 },
});
