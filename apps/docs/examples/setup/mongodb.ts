/** A MongoDB entry beside Postgres: the database service named `catalog` opens it; it reads CATALOG_MONGO_URL, else MONGO_URL, never DATABASE_URL. Its entities take the key t.id("objectId"). Jobs and events stay on the Postgres entry. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { mongo } from "@relkit/mongodb";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({ DATABASE_URL: envVar.secret(), MONGO_URL: envVar.secret() }),
  database: { default: postgres(), catalog: mongo({ pool: { max: 5 } }) },
});
