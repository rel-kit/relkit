/** Emits lookup progress and returns the demonstration order or its declared order-not-found error. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { orderLookupInput, orderLookupOutput } from "../../../platform/schemas.js";

// #region declared-error
export const getOrder = defineFunction({
  // #endregion declared-error
  input: orderLookupInput,
  output: orderLookupOutput,
  progress: z.object({
    stage: z.union([z.literal("lookup-started"), z.literal("lookup-completed")]),
  }),
  // #region declared-error
  errors: ["orders.notFound"],
  handler: async (input, context) => {
    // #endregion declared-error
    await context.progress.emit({ stage: "lookup-started" });
    // #region declared-error
    if (input.orderId === "missing") return context.fail("orders.notFound", input);
    // #endregion declared-error
    await context.progress.emit({ stage: "lookup-completed" });
    return { orderId: input.orderId, status: "confirmed", totalCents: 1_000 };
    // #region declared-error
  },
});
// #endregion declared-error
