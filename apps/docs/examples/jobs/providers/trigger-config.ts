/** Declares the Trigger.dev job service, which reads TRIGGER_API_URL, with inspection disabled until selected. */
import { defineApp } from "relkit/config";
import { env } from "@app/platform/env.js";
import { trigger } from "@relkit/trigger";

export default defineApp({
  id: "relkit-trigger",
  env,
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  providers: { jobs: { default: trigger() } },
});
