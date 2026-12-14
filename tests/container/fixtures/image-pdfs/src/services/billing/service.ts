/** Owns the invoice PDF and the function that renders it. */
import { defineService } from "relkit/services";

export const billing = defineService({ functions: ["billing.renderInvoice"] });
