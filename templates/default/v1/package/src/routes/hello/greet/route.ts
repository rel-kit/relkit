/** Serves greet over HTTP in the package's own project, for development and tests. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "hello.greet",
});
