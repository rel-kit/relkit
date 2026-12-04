/** Redis supplies the connection for the requests cache entry, read from REQUESTS_REDIS_URL or REDIS_URL. */
import { defineApp, defineEnv } from "relkit/config";
import { redis } from "@relkit/redis";

export default defineApp({
  env: defineEnv({}),
  cache: { requests: redis() },
});
