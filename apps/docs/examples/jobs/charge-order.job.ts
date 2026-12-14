import { defineJob, defineTask } from "relkit/jobs";
import { z } from "zod";

export const chargeInput = z.object({
  orderId: z.string().min(1),
  amountCents: z.number().int().positive(),
});

export const charge = defineTask({
  id: "charge",
  version: "1",
  input: chargeInput,
  output: z.object({ chargeId: z.string() }),
  handler: async ({ orderId, amountCents }, context) => {
    // A re-run after a crash repeats this call. The key derives from the order, not from the run,
    // so the payment provider returns the first charge instead of creating a second one.
    // #region key
    const response = await fetch("https://payments.example.com/charges", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": `charge:${orderId}` },
      body: JSON.stringify({ orderId, amountCents }),
      signal: context.signal,
    });
    // #endregion key
    if (!response.ok) throw new Error(`Charge failed with status ${response.status}`);
    const charge = z.object({ id: z.string() }).parse(await response.json());
    return { chargeId: charge.id };
  },
});

// The job `orders.chargeOrder`, which runs the task `orders.charge`.
export const chargeOrder = defineJob({
  task: "orders.charge",
  connection: "queue",
});
