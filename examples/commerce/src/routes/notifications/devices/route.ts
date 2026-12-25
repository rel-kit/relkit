/** Registers the signed-in user's browser or phone for pushes. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "notifications.registerDevice",
});
