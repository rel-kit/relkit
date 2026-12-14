import { defineApp, defineEnv, envVar } from "relkit/config";
import { redis } from "@relkit/redis";

export default defineApp({
  env: defineEnv({}),
  cache: {
    default: redis({ url: envVar.secret("REQUESTS_REDIS_URL") }),
    timeline: redis(),
  },
});
