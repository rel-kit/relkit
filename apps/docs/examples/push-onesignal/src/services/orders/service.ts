/** Declares the orders service with the function that announces an offer. */
import { defineService } from "relkit/services";

export const orders = defineService({ functions: ["orders.announceOffer"] });
