/** Sends one receipt per order in one provider call. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

const order = z.object({
  customerEmail: z.string(),
  customerName: z.string(),
  orderId: z.string(),
});

export const sendReceipts = defineFunction({
  input: z.object({ orders: z.array(order).max(100) }),
  output: z.object({ failed: z.array(z.string()) }),
  dependencies: { emails: ["orders.receipt"] },
  handler: async ({ orders }, context) => {
    // #region batch
    const results = await context.emails.orders.receipt.sendBatch(
      orders.map((order) => ({
        to: order.customerEmail,
        input: { customerName: order.customerName, orderId: order.orderId, totalCents: 0 },
      })),
    );
    // One result per item, in order: { id } or { error }.
    const failed = orders.filter((_, index) => "error" in results[index]!);
    // #endregion batch
    return { failed: failed.map(({ orderId }) => orderId) };
  },
});
