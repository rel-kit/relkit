/** Maps a report path identifier to the order stream and exposes its validated items as server-sent events. */
import { defineRoutes, http } from "relkit/routes";

export const routes = defineRoutes({
  GET: {
    target: "orders.streamOrderReport",
    request: http.input({ reportId: http.path("reportId") }),
    client: { operation: "query" },
    stream: { format: "sse" },
  },
});
