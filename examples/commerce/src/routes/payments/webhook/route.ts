/** Serves payments.handleWebhook under /payments. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "payments.handleWebhook",
});
