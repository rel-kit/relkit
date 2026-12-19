/** Declares the moyasar service: card payments, refunds and Moyasar's webhook. */
import { defineService } from "relkit/services";

export const moyasar = defineService({
  functions: [
    "moyasar.createPayment",
    "moyasar.refund",
    "moyasar.getPayment",
    "moyasar.handleWebhook",
  ],
  events: ["moyasar.paid", "moyasar.failed"],
  middleware: ["moyasar.verifySignature"],
});
