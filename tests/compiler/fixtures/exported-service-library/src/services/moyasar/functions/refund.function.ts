/** Calls a hook and reads a variable by name. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const refund = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  dependencies: { hooks: ["moyasar.findRefund"] },
  handler: async ({ orderId }, context) =>
    `${await context.hooks.moyasar.findRefund({ orderId })}:${context.env.MOYASAR_SECRET_KEY.length}:${context.env.MOYASAR_MODE}`,
});
