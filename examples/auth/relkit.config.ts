/** Declares auth environment requirements and the SQLite database; selects no inspection. */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  env: defineEnv({
    BETTER_AUTH_SECRET: envVar.secret(),
    BETTER_AUTH_URL: envVar.url(),
  }),
  // The database service opens this SQLite file; it reads DATABASE_PATH.
  database: { default: sqlite() },
  server: { port: 3000 },
});
