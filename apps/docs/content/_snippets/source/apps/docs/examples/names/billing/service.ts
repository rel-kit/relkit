/** Lists the billing functions other services may call. */
import { defineService } from "relkit/services";

export const billing = defineService({
  functions: ["billing.charge", "billing.refund"],
});
