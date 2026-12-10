/** Declares the orders service with the status function its route calls. */
import { defineService } from "relkit/services";
import createOrder from "./functions/create-order.function.js";
import priceOrder from "./functions/price-order.function.js";
import updateStatus from "./functions/update-status.function.js";

export default defineService({
  functions: { createOrder, priceOrder, updateStatus },
});
