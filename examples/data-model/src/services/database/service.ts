/** Opens SQLite from the application's `database` entry and registers the users and memberships entities. */
import { defineDatabase } from "relkit/database";
import { User } from "./entities/user.entity.js";
import { Membership } from "./entities/membership.entity.js";

export const database = defineDatabase({ entities: { users: User, memberships: Membership } });
