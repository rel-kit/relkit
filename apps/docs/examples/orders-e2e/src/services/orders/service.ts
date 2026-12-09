/** Declares the orders service and the function its route calls, as the api template does. */
import { defineService } from "relkit/services";
import createOrder from "./functions/create-order.function.js";

export default defineService({ functions: { createOrder } });
