/** Opens the application's `database` entry and registers the Orders entity as `context.database.orders`. */
import { defineDatabase } from "relkit/database";
import { Order } from "./entities/order.entity.js";

export const database = defineDatabase({ entities: { orders: Order } });
