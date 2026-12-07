import { defineApp, defineEnv, env as binding } from "relkit/config";
import { redis } from "@relkit/redis";

export default defineApp({
  env: defineEnv({}),
  cache: {
    default: redis({ url: binding.secret("REQUESTS_REDIS_URL") }),
    timeline: redis(),
  },
});
