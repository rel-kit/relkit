import { redis } from "@relkit/redis";
import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  id: "import-entities-app",
  env: defineEnv({}),
  database: { default: sqlite() },
  cache: { default: redis() },
});
