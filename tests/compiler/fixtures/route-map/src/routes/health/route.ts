import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { handler: () => new Response("ok") },
  HEAD: { id: "health.probe", handler: () => new Response(null) },
});
