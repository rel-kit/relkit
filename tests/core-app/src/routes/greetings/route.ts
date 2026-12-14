/** Greets over HTTP through the greeting service. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "greeting.greet",
});
