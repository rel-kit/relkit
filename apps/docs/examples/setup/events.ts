/** Durable application events are stored in the Postgres database entry, which reads DATABASE_URL. */
import { defineApp, defineEnv } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({}),
  database: { default: postgres() },
});
