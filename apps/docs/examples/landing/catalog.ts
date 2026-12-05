/** Demonstrates a Redis cache entry; the `default` entry reads REDIS_URL. */
import { defineApp, defineEnv } from "relkit/config";
import { redis } from "@relkit/redis";

export default defineApp({
  env: defineEnv({}),
  cache: { default: redis() },
});
