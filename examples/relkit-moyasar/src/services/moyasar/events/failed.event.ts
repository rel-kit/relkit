/** Published once when Moyasar reports a payment failed. */
import { defineEvent } from "relkit/events";
import { z } from "zod";

export const failed = defineEvent({
  id: "failed",
  input: z.object({ paymentId: z.string(), orderId: z.string(), reason: z.string() }),
});
