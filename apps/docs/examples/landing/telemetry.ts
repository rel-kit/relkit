import { defineApp, defineEnv, envVar } from "relkit/config";
import { otlp } from "@relkit/otlp";
import { sentry } from "@relkit/sentry";

export default defineApp({
  env: defineEnv({}),
  telemetry: {
    redaction: { mode: "development-redacted", maxBytes: 65_536 },
    localRetention: { maxRecords: 2_000, maxAgeMs: 3_600_000 },
    exportSampling: { traceRate: 0.25, minimumLogLevel: "info" },
    exporters: {
      errors: sentry({ dsn: envVar.secret("SENTRY_DSN") }),
      traces: otlp({ endpoint: envVar.url("OTLP_ENDPOINT") }),
    },
  },
});
