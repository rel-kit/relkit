/** Runs the task of the same name; the job and the task share the name `orders.exportOrders`. */
import { defineJob } from "relkit/jobs";

export const exportOrders = defineJob({ task: "orders.exportOrders" });
