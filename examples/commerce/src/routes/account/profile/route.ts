/** Maps profile GET requests to the account session function; a session is required. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "account.accountSession", auth: "required" },
});
