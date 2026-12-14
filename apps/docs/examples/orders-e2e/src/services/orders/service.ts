/** Declares the orders service and the function its route calls, as the api template does. */
import { defineService } from "relkit/services";

export const orders = defineService({ functions: ["orders.createOrder"] });
