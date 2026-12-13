/** Owns the invoice PDF and the function that renders it. */
import { defineService } from "relkit/services";
import renderInvoice from "./functions/render-invoice.function.js";

export default defineService({ functions: { renderInvoice } });
