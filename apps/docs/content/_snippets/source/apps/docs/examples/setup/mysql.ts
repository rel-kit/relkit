/** A MySQL entry beside Postgres: the database service named `analytics` opens it; it reads ANALYTICS_MYSQL_URL, else MYSQL_URL, never DATABASE_URL. Jobs and events stay on the Postgres entry. */
import { defineApp, defineEnv, env } from "relkit/config";
import { mysql } from "@relkit/mysql";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({ DATABASE_URL: env.secret(), MYSQL_URL: env.secret() }),
  database: { default: postgres(), analytics: mysql({ pool: { max: 5 } }) },
});
