/** Exposes the export task to callers as a job, naming the task instead of importing it. */
import { defineJob } from "relkit/jobs";

export const exportOrders = defineJob({
  task: "orders.exportOrders",
  client: { public: true, operations: ["trigger", "get"], fields: ["status", "output"] },
});
