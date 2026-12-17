/** Checks the signature of every webhook request; the package suggests this mount to every importer. */
import { defineMiddleware } from "relkit/routes";

export const verifySignature = defineMiddleware("/moyasar/webhook", "moyasar.verifySignature");
