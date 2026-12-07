/** Agent checkpoints and live updates both use the Redis cache entry, which reads REDIS_URL. */
import { defineApp, defineEnv } from "relkit/config";
import { redis } from "@relkit/redis";

export default defineApp({
  env: defineEnv({}),
  cache: { default: redis() },
});
