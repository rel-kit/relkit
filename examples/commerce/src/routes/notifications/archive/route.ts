/** Takes notifications out of the inbox; the filter `archived` still lists them. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "notifications.archive",
});
