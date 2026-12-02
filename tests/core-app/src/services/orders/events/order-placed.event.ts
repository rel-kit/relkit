/** Announces an accepted order to other services. */
import { defineEvent } from "relkit/events";
import { z } from "zod";

const orderPlaced = defineEvent({
  id: "orders.placed",
  version: 1,
  input: z.object({ orderId: z.string() }),
});

declare global {
  namespace Relkit {
    interface EventRegistry {
      readonly "orders.placed": typeof orderPlaced;
    }
  }
}

export default orderPlaced;
