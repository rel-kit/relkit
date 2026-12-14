/** What the generated context registry declares for the docs' email and PDF examples. */
import type { orderReceipt } from "./emails/order-receipt.email.js";
import type { invoice } from "./pdfs/invoice.pdf.js";

declare global {
  namespace Relkit {
    interface Emails {
      "orders.receipt": typeof orderReceipt;
    }
    interface Pdfs {
      "orders.invoice": typeof invoice;
    }
  }
}

export {};
