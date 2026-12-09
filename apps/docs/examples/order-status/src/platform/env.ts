/** Declares the log level the api template reads from the environment. */
import { defineEnv, env } from "relkit/config";

export default defineEnv({
  LOG_LEVEL: env.literal("trace", "debug", "info", "warn", "error").default("info"),
});
