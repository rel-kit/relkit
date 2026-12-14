import { defineRoute, defineRoutes } from "relkit/routes";

const table = defineRoutes({ GET: { handler: () => new Response("table") } });
export const GET = table.GET ?? defineRoute({ handler: () => new Response("named") });
