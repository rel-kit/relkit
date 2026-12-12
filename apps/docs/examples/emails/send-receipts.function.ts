/** Sends one receipt per order in one provider call. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import orderReceipt from "./order-receipt.email.js";

const order = z.object({
  customerEmail: z.string(),
  customerName: z.string(),
  orderId: z.string(),
});

export default defineFunction({
  id: "orders.send-receipts",
  input: z.object({ orders: z.array(order).max(100) }),
  output: z.object({ failed: z.array(z.string()) }),
  dependencies: { emails: { orderReceipt } },
  handler: async ({ orders }, context) => {
    // #region batch
    const results = await context.emails.orderReceipt.sendBatch(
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
