import { defineService } from "relkit";
import closeOrder from "./functions/close-order.function.js";

export default defineService({ functions: { closeOrder } });
