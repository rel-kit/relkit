/** Registers the export task as a public job exposing trigger, get, list and watch with progress/output fields. */
import { defineJob } from "relkit/jobs";

export const exportOrders = defineJob({
  name: "exportOrders",
  id: "orders.export-orders",
  task: "orders.exportOrders",
  client: {
    public: true,
    operations: ["trigger", "get", "list", "watch"],
    fields: ["status", "progress", "output"],
  },
});
