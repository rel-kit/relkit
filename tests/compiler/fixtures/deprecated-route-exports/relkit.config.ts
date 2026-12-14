import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "deprecated-route-exports",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
});
