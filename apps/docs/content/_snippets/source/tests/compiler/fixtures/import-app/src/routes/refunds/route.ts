/** Serves the import's refund over HTTP; the import's access rule guards it. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "payments.refund" });
