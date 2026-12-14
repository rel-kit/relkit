import { defineEnv, envVar } from "relkit/config";

export const env = defineEnv({
  APP_ENV: envVar.literal("development", "test", "production").default("development"),
  DATABASE_PATH: envVar.string().default(".relkit/commerce.sqlite"),
  BETTER_AUTH_SECRET: envVar.secret().default("development-only-auth-secret-32-characters"),
});
