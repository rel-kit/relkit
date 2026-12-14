import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "deprecated-export-name",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
});
