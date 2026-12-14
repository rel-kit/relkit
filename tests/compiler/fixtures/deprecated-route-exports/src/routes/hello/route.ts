import { defineRoute } from "relkit/routes";

// The earlier form: one defineRoute export per method, where one defineRoutes map holds them now.
export const GET = defineRoute({ handler: () => new Response("Hello") });
