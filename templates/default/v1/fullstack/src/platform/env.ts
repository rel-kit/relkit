import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({
  APP_ENV: envVar.literal("development", "test", "production").default("development"),
});
