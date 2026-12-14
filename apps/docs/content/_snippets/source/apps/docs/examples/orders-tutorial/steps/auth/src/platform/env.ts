import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({
  LOG_LEVEL: envVar.literal("trace", "debug", "info", "warn", "error").default("info"),
  BETTER_AUTH_SECRET: envVar.secret(),
  BETTER_AUTH_URL: envVar.url(),
});
