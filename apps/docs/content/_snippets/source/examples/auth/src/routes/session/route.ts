/** Maps session GET requests to account session observation, including the explicit anonymous result. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "account.session",
});
