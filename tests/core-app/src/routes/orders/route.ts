/** Accepts an order, whose event the notifications service consumes. */
import { defineRoute } from "relkit/routes";
import orders from "@app/services/orders/service.js";

export const POST = defineRoute({ target: orders.placeOrder });
