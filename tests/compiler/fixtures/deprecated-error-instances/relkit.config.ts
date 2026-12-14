import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "deprecated-error-instances",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
});
