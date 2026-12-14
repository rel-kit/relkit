/** Opens SQLite from the application's `database` entry and registers Better Auth's generated entities. */
import { defineDatabase } from "relkit/database";
import { authEntities } from "./entities/auth.entities.js";

export const database = defineDatabase({ entities: { ...authEntities } });
