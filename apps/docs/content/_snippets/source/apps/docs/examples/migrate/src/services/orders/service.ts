/** Declares the orders service and the functions its routes may call. */
import { defineService } from "relkit/services";

export const orders = defineService({ functions: ["orders.createOrder", "orders.getOrder"] });
