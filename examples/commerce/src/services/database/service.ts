/** Opens SQLite from the application's `database` entry with the commerce entities and Better Auth's generated ones. */
import { defineDatabase } from "relkit/database";
import { Announcement } from "./entities/announcement.entity.js";
import { Customer } from "./entities/customer.entity.js";
import { Order } from "./entities/order.entity.js";
import { StoreSales } from "./entities/store-sales.view.js";
import { User } from "./entities/user.entity.js";
import { authEntities } from "./entities/auth.entities.js";

export const database = defineDatabase({
  entities: {
    ...authEntities,
    users: User,
    announcements: Announcement,
    customers: Customer,
    orders: Order,
    storeSales: StoreSales,
  },
});
