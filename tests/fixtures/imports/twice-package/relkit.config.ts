import { redis } from "@relkit/redis";
import { defineApp, defineEnv, envVar } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  id: "entities-package",
  env: defineEnv({ MOYASAR_SECRET_KEY: envVar.secret() }),
  database: { default: sqlite() },
  cache: { default: redis() },
});
