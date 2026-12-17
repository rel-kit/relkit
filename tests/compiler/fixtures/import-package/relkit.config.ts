import { redis } from "@relkit/redis";
import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "import-package",
  env: defineEnv({ MOYASAR_SECRET_KEY: envVar.secret() }),
  cache: { default: redis() },
});
