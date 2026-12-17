/** Mounts payments.verifySignature at /payments/webhook. */
import { defineMiddleware } from "relkit/routes";

export const paymentsVerifySignature = defineMiddleware(
  "/payments/webhook",
  "payments.verifySignature",
);
