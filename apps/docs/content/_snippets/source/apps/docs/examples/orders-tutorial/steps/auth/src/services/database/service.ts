/** Registers Better Auth's generated entities beside the Orders entity on the one database service. */
import { defineDatabase } from "relkit/database";
import { Order } from "./entities/order.entity.js";
import { authEntities } from "./entities/auth.entities.js";

export const database = defineDatabase({ entities: { ...authEntities, orders: Order } });
