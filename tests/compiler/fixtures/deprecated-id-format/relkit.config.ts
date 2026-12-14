import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "deprecated-id-format",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
});
