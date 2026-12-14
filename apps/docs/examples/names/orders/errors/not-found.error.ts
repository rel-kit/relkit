/** An order that does not exist. Its name, and the code callers branch on, is orders.notFound. */
import { defineError } from "relkit/functions";
import { z } from "zod";

export const notFound = defineError({
  id: "notFound",
  data: z.object({ orderId: z.string() }),
  message: ({ orderId }) => `Order ${orderId} was not found`,
  http: { status: 404 },
  retry: { kind: "later", afterMs: 1_000 },
});
