/** Maps the HTTP endpoint to its owning service's public member. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "hello.hello", client: { operation: "query" } },
});
