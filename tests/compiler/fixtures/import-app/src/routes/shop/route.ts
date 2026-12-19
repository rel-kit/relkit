/** Serves checkout over HTTP. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "shop.checkout" });
