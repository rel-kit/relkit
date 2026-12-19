/** Declares the moyasar service, as in any RelKit application. */
import { defineService } from "relkit/services";

export const moyasar = defineService({ functions: ["moyasar.createPayment"] });
