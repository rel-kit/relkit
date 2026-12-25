/** Stops the pushes to one browser or phone. It needs no session, so a sign-out can call it. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  DELETE: "notifications.unregisterDevice",
});
