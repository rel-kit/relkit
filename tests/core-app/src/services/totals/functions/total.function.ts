/** Records a span, an event, attributes and a log around a calculation. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export default defineFunction({
  id: "totals.total",
  input: z.object({ quantity: z.number().int().positive() }),
  output: z.object({ totalCents: z.number().int() }),
  handler: async ({ quantity }, context) => {
    const totalCents = await context.trace.span(
      "totals.calculate",
      { attributes: { "totals.strategy": "fixed" } },
      async () => quantity * 100,
    );
    context.trace.event("totals.calculated", { "totals.cents": totalCents });
    context.log.info("core.total.calculated", { quantity, totalCents });
    return { totalCents };
  },
});
