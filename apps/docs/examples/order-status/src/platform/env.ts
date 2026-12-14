/** Declares the log level the api template reads from the environment. */
import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({
  LOG_LEVEL: envVar.literal("trace", "debug", "info", "warn", "error").default("info"),
});
