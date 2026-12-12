/** Selects commerce's runtime, explicit Scalar reference UI and development inspection bridge.
 * Application service data and migration history remain owned by their declared services.
 */
import { defineApp, env as binding } from "relkit/config";
import { inngest } from "@relkit/inngest";
import { otlp } from "@relkit/otlp";
import { redis } from "@relkit/redis";
import { resend } from "@relkit/resend";
import { s3 } from "@relkit/s3";
import { sentry } from "@relkit/sentry";
import { sqlite } from "relkit/database";
import env from "@app/platform/env.js";

export default defineApp({
  id: "commerce-api",
  env,
  // The database service opens this SQLite file; it reads DATABASE_PATH.
  database: { default: sqlite() },
  // #region storage-profile
  // The entry key is where objects live. Both the assets and the agent workspace buckets use
  // `assets`, so they keep sharing one bucket; its variables are ASSETS_S3_*, then S3_*.
  storage: {
    // #region storage-local-profile
    assets: s3(),
    // #endregion storage-local-profile
    receipts: s3({ signedUrlTtlSeconds: 300 }),
  },
  // #endregion storage-profile
  // #region cache-profile
  // Each key is the name its data is stored under, so the old profile names stay as keys.
  cache: {
    // #region cache-local-profile
    requests: redis(),
    // #endregion cache-local-profile
    timeline: redis(),
    // #region realtime-profiles
    default: redis({ url: binding.secret("REALTIME_REDIS_URL") }),
    agents: redis({ url: binding.secret("AGENT_STATE_REDIS_URL") }),
    // #endregion realtime-profiles
  },
  // #endregion cache-profile
  // #region jobs-profile
  // The one job service runs every job; INNGEST_BASE_URL names its address.
  // `relkit dev` keeps every email in the local outbox; `--send-emails` and `relkit start` send
  // through Resend with RESEND_API_KEY.
  providers: { default: inngest(), email: resend() },
  // #endregion jobs-profile
  // #region telemetry
  telemetry: {
    redaction: { mode: "development-redacted", maxBytes: 65_536 },
    localRetention: { maxRecords: 2_000, maxAgeMs: 3_600_000, maxBytes: 16_777_216 },
    exportSampling: { traceRate: 0.25, minimumLogLevel: "info" },
    exporters: {
      errors: sentry({
        dsn: binding.secret("SENTRY_DSN"),
        environment: binding.string("SENTRY_ENVIRONMENT"),
      }),
      traces: otlp({
        endpoint: binding.url("OTLP_ENDPOINT"),
        headers: { authorization: binding.secret("OTLP_AUTHORIZATION") },
        serviceName: "commerce-api",
      }),
    },
  },
  // #endregion telemetry
  server: {
    port: 4000,
    maxBodyBytes: 1_048_576,
    apiDocs: {
      ui: "scalar",
      enabledInProduction: false,
      excludeDomains: ["database", "navigation", "telemetry", "auth"],
    },
  },
  inspector: { enabled: true },
});
