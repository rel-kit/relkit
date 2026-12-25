/** The mail service gave no answer or refused. `retry` lets a durable delivery try again. */
import { defineError } from "relkit/functions";
import { z } from "zod";

export const mailUnavailable = defineError({
  id: "mailUnavailable",
  data: z.object({ orderId: z.string() }),
  message: "The mail service is unavailable",
  retry: "later",
});
