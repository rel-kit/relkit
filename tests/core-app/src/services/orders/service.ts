/** Owns orders and the event other services react to. */
import { defineService } from "relkit/services";

export const orders = defineService({ functions: ["orders.place"], events: ["orders.placed"] });
