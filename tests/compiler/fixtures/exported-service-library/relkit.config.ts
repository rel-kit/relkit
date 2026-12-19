import { redis } from "@relkit/redis";
import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "exported-service-library",
  env: defineEnv({
    MOYASAR_SECRET_KEY: envVar.secret().default("sk_dev_only"),
    MOYASAR_MODE: envVar.literal("test", "live").default("test"),
  }),
  cache: { default: redis() },
});
