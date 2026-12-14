/** Publishes an announcement over HTTP. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "announcements.announce",
});
