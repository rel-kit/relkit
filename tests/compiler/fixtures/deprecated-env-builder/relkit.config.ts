import { defineApp, defineEnv, env } from "relkit/config";

export default defineApp({
  id: "deprecated-env-builder",
  env: defineEnv({ SERVICE_PORT: env.port().default(3000) }),
});
