/** Schedules a receipt, reads its status, moves it and cancels it. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const scheduleReceipt = defineFunction({
  input: z.object({ customerEmail: z.string(), orderId: z.string() }),
  output: z.object({ status: z.string() }),
  dependencies: { emails: ["orders.receipt"] },
  handler: async ({ customerEmail, orderId }, context) => {
    const receipt = context.emails.orders.receipt;
    // #region schedule
    const { id } = await receipt.send({
      to: customerEmail,
      input: { customerName: "Ada", orderId, totalCents: 12_500 },
      scheduledAt: "2027-01-05T09:00:00Z",
    });
    // #endregion schedule
    // #region manage
    const { status } = await receipt.get(id);
    await receipt.update(id, { scheduledAt: new Date("2027-01-06T09:00:00Z") });
    await receipt.cancel(id);
    // #endregion manage
    return { status };
  },
});
