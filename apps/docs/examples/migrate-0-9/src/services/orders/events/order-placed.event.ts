import { defineEvent } from "relkit/events";
import { s } from "relkit/schema";

export const placed = defineEvent({
  id: "placed",
  version: 1,
  input: s.object({ orderId: s.string() }),
});
