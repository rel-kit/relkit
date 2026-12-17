import { redis } from "@relkit/redis";
import { defineApp, defineEnv, envVar } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  id: "entities-package",
  env: defineEnv({ MOYASAR_SECRET_KEY: envVar.secret() }),
  database: { default: postgres() },
  cache: { default: redis() },
});
