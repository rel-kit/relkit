import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "deprecated-reference-imports",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
});
