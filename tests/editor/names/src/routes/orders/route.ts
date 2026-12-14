/** The orders routes: one map whose targets are functions' names. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ GET: "orders.getOrder", POST: "orders.createOrder" });
