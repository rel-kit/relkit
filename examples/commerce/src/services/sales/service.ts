/** Declares the sales service: orders placed per store, and the store's sales reports. */
import { defineService } from "relkit/services";
import customerRevenue from "./functions/customer-revenue.function.js";
import placeOrder from "./functions/place-order.function.js";
import storeSales from "./functions/store-sales.function.js";

export default defineService({ functions: { placeOrder, storeSales, customerRevenue } });
