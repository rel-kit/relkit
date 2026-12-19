/** The exported service with entities, props and a cache. */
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
});
