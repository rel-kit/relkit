/** A MySQL entry beside Postgres: the database service named `analytics` opens it; it reads ANALYTICS_MYSQL_URL, else MYSQL_URL, never DATABASE_URL. Jobs and events stay on the Postgres entry. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { mysql } from "@relkit/mysql";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({ DATABASE_URL: envVar.secret(), MYSQL_URL: envVar.secret() }),
  database: { default: postgres(), analytics: mysql({ pool: { max: 5 } }) },
});
