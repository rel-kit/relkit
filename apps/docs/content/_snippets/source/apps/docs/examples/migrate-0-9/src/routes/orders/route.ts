import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: { target: "orders.placeOrder", auth: "required" } });
