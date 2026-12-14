/** Auth shares the application's database entry; credentials remain in the backend environment. */
import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  env: defineEnv({
    DATABASE_URL: envVar.secret(),
    BETTER_AUTH_URL: envVar.url(),
    BETTER_AUTH_SECRET: envVar.secret(),
  }),
});
