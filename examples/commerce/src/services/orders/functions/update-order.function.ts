/** Returns the requested demonstration order state after publishing its update to the order-specific channel. */
import { defineFunction } from "relkit/functions";
import { orderLookupOutput, orderMutationInput } from "../../../platform/schemas.js";

export const updateOrder = defineFunction({
  input: orderMutationInput,
  output: orderLookupOutput,
  dependencies: { channels: ["orders.updates"] },
  handler: async ({ orderId, state }, context) => {
    const result = { orderId, status: state, totalCents: 1_000 };
    await context.channels.orders.updates.trigger({ orderId }, "status.changed", result);
    return result;
  },
});
