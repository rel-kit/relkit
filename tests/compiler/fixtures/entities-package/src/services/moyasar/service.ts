/** The exported service with entities. */
import { defineService } from "relkit/services";

export const moyasar = defineService({
  functions: ["moyasar.record", "moyasar.list", "moyasar.refund"],
});
