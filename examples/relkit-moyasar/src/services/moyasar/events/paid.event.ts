/** Published once when Moyasar reports a payment paid. */
import { defineEvent } from "relkit/events";
import { z } from "zod";

export const paid = defineEvent({
  id: "paid",
  input: z.object({ paymentId: z.string(), orderId: z.string(), amount: z.number().int() }),
});
