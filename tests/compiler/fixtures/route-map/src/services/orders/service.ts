import { defineService } from "relkit";
import { deleteOrder } from "./functions/delete-order.function.js";
import { getOrder } from "./functions/get-order.function.js";
import { streamReport } from "./functions/stream-report.function.js";

export const orders = defineService({ functions: { getOrder, deleteOrder, streamReport } });
