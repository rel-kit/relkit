/** Demonstrates a durable export task by logging the count and returning the requested order count. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";

export const exportOrders = defineTask({
  version: "1",
  execution: "durable",
  input: z.object({ orderIds: z.array(z.string()) }),
  output: z.object({ exported: z.number().int().nonnegative() }),
  job: {
    client: {
      public: true,
      operations: ["trigger"],
      fields: ["status", "output"],
    },
  },
  handler: async ({ orderIds }, context) => {
    context.log.info("fake order export", { count: orderIds.length });
    return { exported: orderIds.length };
  },
});
