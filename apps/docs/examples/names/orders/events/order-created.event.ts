import { defineEvent } from "relkit/events";
import { s } from "relkit/schema";

export const orderCreated = defineEvent({
  version: 1,
  input: s.object({ orderId: s.string() }),
});
