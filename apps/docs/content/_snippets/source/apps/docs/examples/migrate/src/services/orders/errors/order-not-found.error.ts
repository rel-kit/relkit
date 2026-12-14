/** Declares the missing-order failure and its HTTP 404 status. */
import { defineError } from "relkit/functions";
import { z } from "zod";

export const notFound = defineError({
  id: "notFound",
  data: z.object({ orderId: z.string() }),
  message: ({ orderId }) => `Order ${orderId} was not found`,
  http: { status: 404 },
});
