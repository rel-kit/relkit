/** The Postgres entry gives `relkit docker` its Postgres service; the Drizzle client reads the same DATABASE_URL. */
import { defineApp, defineEnv, env } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({ DATABASE_URL: env.secret() }),
  database: { default: postgres() },
});
