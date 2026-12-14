import { defineApp, defineEnv, envVar } from "relkit/config";
import { redis } from "@relkit/redis";

export default defineApp({
  id: "deprecated-test-providers",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  cache: { default: redis({ url: envVar.secret("CACHE_URL") }) },
});
