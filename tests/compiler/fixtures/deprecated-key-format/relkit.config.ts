import { defineApp, defineEnv, envVar } from "relkit/config";
import { redis } from "@relkit/redis";

export default defineApp({
  id: "deprecated-key-format",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  // The earlier form: an entry key with "-".
  cache: { "session-store": redis({ url: envVar.secret("CACHE_URL") }) },
});
