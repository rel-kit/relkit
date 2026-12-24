import { defineService } from "relkit/services";

export const orders = defineService({ functions: ["orders.shipOrder"] });
