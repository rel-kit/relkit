/** Opens the SQLite database of the auth tables from the `auth` entry, with Better Auth's generated entities. */
import { defineDatabase } from "relkit/database";
import { authEntities } from "./entities/auth.entities.js";

export const database = defineDatabase({ connection: "auth", entities: { ...authEntities } });
