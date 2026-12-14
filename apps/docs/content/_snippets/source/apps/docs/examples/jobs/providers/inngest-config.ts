/** Declares the Inngest job service, which reads INNGEST_BASE_URL, with inspection disabled until selected. */
import { defineApp } from "relkit/config";
import { env } from "@app/platform/env.js";
import { inngest } from "@relkit/inngest";

export default defineApp({
  id: "relkit-inngest",
  env,
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  providers: { jobs: { default: inngest() } },
});
