import { defineApp, defineEnv, envVar } from "relkit/config";
import { resend } from "@relkit/resend";

export default defineApp({
  id: "deprecated-provider-map",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  // The earlier form: one flat map of entries.
  providers: { marketing: resend() },
});
