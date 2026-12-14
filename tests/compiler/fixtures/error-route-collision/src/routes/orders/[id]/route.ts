import { http } from "relkit";
import { s } from "relkit/schema";
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: {
    id: "collision.first",
    target: "collision.get",
    request: http.input({ id: http.path("id") }),
    responses: [http.success(200, s.object({ id: s.string() }))],
  },
});
