/** Returns the validated demonstration deletion result consumed by the order DELETE route. */
import { defineFunction } from "relkit/functions";
import { orderDeleteInput, orderDeleteOutput } from "../../../platform/schemas.js";

export const deleteOrder = defineFunction({
  input: orderDeleteInput,
  output: orderDeleteOutput,
  handler: async ({ orderId }) => ({ orderId, deleted: true }),
});
