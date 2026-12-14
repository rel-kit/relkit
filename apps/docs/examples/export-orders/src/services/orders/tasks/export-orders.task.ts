/** Exports the requested orders in the background and returns how many it exported; its job lets clients trigger it. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";

export const exportOrders = defineTask({
  version: "1",
  execution: "durable",
  input: z.object({ orderIds: z.array(z.string()) }),
  output: z.object({ exported: z.number().int().nonnegative() }),
  // #region job
  job: {
    client: {
      public: true,
      operations: ["trigger"],
      fields: ["status", "output"],
    },
  },
  // #endregion job
  handler: async ({ orderIds }, context) => {
    context.log.info("fake order export", { count: orderIds.length });
    return { exported: orderIds.length };
  },
});
