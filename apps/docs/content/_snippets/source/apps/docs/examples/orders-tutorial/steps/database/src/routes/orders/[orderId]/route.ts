/** Maps the order GET route to its service lookup member with inferred path input and validated response. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ GET: "orders.getOrder" });
