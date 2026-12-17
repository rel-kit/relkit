/** The exported service the import tests mount. */
import { defineService } from "relkit/services";

export const moyasar = defineService({
  functions: ["moyasar.charge", "moyasar.lookup", "moyasar.refund", "moyasar.status"],
  middleware: ["moyasar.verifySignature"],
});
