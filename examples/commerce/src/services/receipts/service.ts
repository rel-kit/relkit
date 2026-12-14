/** Declares the receipts service boundary without acquiring native clients. */
import { defineService } from "relkit/services";

export const receipts = defineService({ functions: ["receipts.sendReceipt"] });
