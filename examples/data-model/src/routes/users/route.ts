/** Maps users GET requests to the service's email-domain model query through the inferred HTTP contract. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "users.listUsers",
});
