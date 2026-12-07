/** Registers the export task as a public job that clients may trigger; the Postgres backend keeps its runs. */
import { defineJob } from "relkit/jobs";
import exportOrders from "@app/services/orders/tasks/export-orders.task.js";

const exportOrdersJob = defineJob({
  id: "orders.export-orders-job",
  name: "exportOrders",
  task: exportOrders,
  client: {
    public: true,
    operations: ["trigger"],
    fields: ["status", "output"],
  },
});

export default exportOrdersJob;
