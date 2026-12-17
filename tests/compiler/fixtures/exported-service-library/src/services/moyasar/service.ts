/** The exported service under test. */
import { defineService } from "relkit/services";

export const moyasar = defineService({
  functions: ["moyasar.createPayment", "moyasar.refund"],
  middleware: ["moyasar.track"],
});
