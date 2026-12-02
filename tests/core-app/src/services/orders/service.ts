/** Owns orders and the event other services react to. */
import { defineService } from "relkit/services";
import orderPlaced from "./events/order-placed.event.js";
import placeOrder from "./functions/place-order.function.js";

export default defineService({ functions: { placeOrder }, events: { orderPlaced } });
