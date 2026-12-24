import { defineDatabase } from "relkit/database";
import { Order } from "./entities/order.entity.js";

export const database = defineDatabase({ entities: { orders: Order } });
