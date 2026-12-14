/** Maps protected profile GET requests to the account service's native session observation. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "account.session", auth: "required" },
});
