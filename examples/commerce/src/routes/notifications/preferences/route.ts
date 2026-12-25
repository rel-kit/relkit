/** Shows which notifications the signed-in user gets, and turns one on or off. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "notifications.getPreferences", client: { operation: "query" } },
  PUT: "notifications.setPreference",
});
