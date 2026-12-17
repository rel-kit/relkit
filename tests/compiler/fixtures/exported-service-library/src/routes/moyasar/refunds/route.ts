import { defineRoutes } from "relkit/routes";

/** A raw route: it has no function to name, so it is not suggested. */
export const routes = defineRoutes({ GET: { handler: () => new Response("ok") } });
