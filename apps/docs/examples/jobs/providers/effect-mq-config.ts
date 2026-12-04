/** Declares the EffectMQ job service with inspection disabled until selected. */
import { defineApp, env as binding } from "relkit/config";
import env from "@app/platform/env.js";
import { effectMq } from "@relkit/effect-mq";

export default defineApp({
  id: "relkit-effect-mq",
  env,
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  providers: { "effect-mq": effectMq({ postgresUrl: binding.secret("DATABASE_URL") }) },
});
