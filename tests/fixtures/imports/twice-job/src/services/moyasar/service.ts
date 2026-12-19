/** The exported service with entities, props, a cache and a job, which needs Postgres. */
import { defineService } from "relkit/services";

export const moyasar = defineService({
  functions: [
    "moyasar.record",
    "moyasar.list",
    "moyasar.refund",
    "moyasar.settings",
    "moyasar.remember",
    "moyasar.recall",
  ],
  tasks: ["moyasar.settle"],
});
