/** Declares auth environment requirements and the SQLite database; selects no inspection. */
import { defineApp, defineEnv, env } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  env: defineEnv({
    BETTER_AUTH_SECRET: env.secret(),
    BETTER_AUTH_URL: env.url(),
  }),
  // The database service opens this SQLite file; it reads DATABASE_PATH.
  database: { default: sqlite() },
  server: { port: 3000 },
});
