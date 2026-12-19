/** A payment the card issuer declined. */
import { defineError } from "relkit/functions";
import { s } from "relkit/schema";

export const declined = defineError({
  id: "declined",
  data: s.object({ reason: s.string() }),
  message: "The payment was declined.",
  http: { status: 402 },
});
