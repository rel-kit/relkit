import { defineRoute, defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ GET: { handler: () => new Response("map") } });
export const POST = defineRoute({ handler: () => new Response("named") });
