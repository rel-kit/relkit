import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "deprecated-check-boolean",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  check: { unusedErrors: true },
});
