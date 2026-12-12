/** What `.relkit/generated/template-checks.ts` asserts: the template takes the email's input. */
import type { TemplateFor } from "relkit/emails";
import type OrderReceipt from "./order-receipt.js";

null! as typeof OrderReceipt satisfies TemplateFor<"orders.receipt">;
