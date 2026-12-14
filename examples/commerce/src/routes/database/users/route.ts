/** Maps GET to the users service's database listing with its inferred request and response contract. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "users.databaseUsers",
});
