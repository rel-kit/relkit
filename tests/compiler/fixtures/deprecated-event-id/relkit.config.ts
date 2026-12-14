import { defineApp, defineEnv, envVar } from "relkit/config";

export default defineApp({
  id: "deprecated-event-id",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  // The event keeps a dotted ID its recorded events are keyed by; this fixture shows how its
  // event function names it, so the kept ID itself is not reported.
  check: { idFormat: "off" },
});
