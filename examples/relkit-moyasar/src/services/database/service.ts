/** The package's own database service, which registers the moyasar entities for development and tests. */
import { defineDatabase } from "relkit/database";
import { Payment } from "../moyasar/entities/payment.entity.js";
import { WebhookEvent } from "../moyasar/entities/webhook-event.entity.js";

export const database = defineDatabase({
  entities: { payments: Payment, webhookEvents: WebhookEvent },
});
