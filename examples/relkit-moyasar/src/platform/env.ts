/** The variables the moyasar service reads: its API key, its webhook secret and the API address. */
import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({
  LOG_LEVEL: envVar.literal("trace", "debug", "info", "warn", "error").default("info"),
  MOYASAR_SECRET_KEY: envVar.secret(),
  MOYASAR_WEBHOOK_SECRET: envVar.secret(),
  MOYASAR_API_URL: envVar.url().default(new URL("https://api.moyasar.com/v1")),
});
