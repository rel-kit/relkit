/** A webhook delivery already handled, so a redelivery changes nothing. */
import { defineEntity } from "relkit/database";

export const WebhookEvent = defineEntity("WebhookEvent", (t) => ({
  id: t.id(),
  eventId: t.string().unique(),
  type: t.string(),
  moyasarId: t.string().index(),
}));
