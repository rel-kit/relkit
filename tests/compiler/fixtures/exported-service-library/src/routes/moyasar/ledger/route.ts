import { defineRoutes } from "relkit/routes";

/** Names a function of a service with no export.ts, so it is not suggested. */
export const routes = defineRoutes({ GET: "ledger.record" });
