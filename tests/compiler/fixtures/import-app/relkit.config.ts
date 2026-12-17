import { redis } from "@relkit/redis";
import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "import-app",
  env: defineEnv({ SHOP_NAME: envVar.string().default("Acme") }),
  cache: { default: redis() },
});
