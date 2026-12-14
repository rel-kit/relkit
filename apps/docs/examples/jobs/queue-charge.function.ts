import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { chargeInput } from "./charge-order.job.js";

export const queueCharge = defineFunction({
  input: chargeInput,
  output: z.object({ accepted: z.boolean(), runId: z.string() }),
  dependencies: { jobs: ["orders.chargeOrder"] },
  handler: async (input, context) => {
    // Triggering twice with the same key returns the first run instead of starting another.
    // #region trigger
    const run = await context.jobs.orders.chargeOrder.trigger(input, {
      idempotencyKey: `charge:${input.orderId}`,
    });
    // #endregion trigger
    return { accepted: run.accepted, runId: run.runId };
  },
});
