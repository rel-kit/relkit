/** A payment Moyasar declined, with the reason it gave. */
import { defineError } from "relkit/functions";
import { z } from "zod";

export const declined = defineError({
  id: "declined",
  data: z.object({ reason: z.string() }),
  message: "The payment was declined.",
  http: { status: 402 },
});
