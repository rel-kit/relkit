/** Serves every GET under /legacy from the existing Hono app until its endpoints move. */
import { defineRoutes } from "relkit/routes";
import legacy from "../../../platform/legacy/app.js";

export const routes = defineRoutes({
  GET: { handler: (request) => legacy.fetch(request) },
});
