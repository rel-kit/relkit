/** The app's environment contract: a log level with a default and an API key marked as sensitive. */
import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({
  LOG_LEVEL: envVar.literal("trace", "debug", "info", "warn", "error").default("info"),
  PAYMENTS_API_KEY: envVar.secret().optional(),
});
