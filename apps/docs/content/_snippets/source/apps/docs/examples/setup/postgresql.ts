/** The Postgres entry opens the database service and gives `relkit docker` its Postgres service; it reads DATABASE_URL, which the environment requires. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  env: defineEnv({ DATABASE_URL: envVar.secret() }),
  // The pool of the database service; jobs and events on this entry keep a pool of their own.
  database: { default: postgres({ pool: { max: 10 } }) },
});
