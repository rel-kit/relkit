/** The package's own database service, which registers the exported service's entities by hand. */
import { defineDatabase } from "relkit/database";
import { Payment } from "../moyasar/entities/payment.entity.js";
import { Refund } from "../moyasar/entities/refund.entity.js";

export const database = defineDatabase({ entities: { payments: Payment, refunds: Refund } });
