/** Maps announcement reads and writes to service functions, preserving query/mutation client operations. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: {
    target: "announcements.getAnnouncements",
    client: { operation: "query" },
  },
  POST: {
    target: "announcements.postAnnouncement",
    client: { operation: "mutation" },
  },
});
