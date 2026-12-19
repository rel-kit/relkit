/** Serves checkout: an order and its card payment in one request. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: { target: "orders.checkout", successStatus: 201 } });
