/** Declares task application defaults with inspection disabled until selected. */
import { defineApp } from "relkit/config";
import { postgres } from "@relkit/postgres";
import env from "@app/platform/env.js";
// relkit:create:deployment-imports

export default defineApp({
  env,
  // Jobs and schedules run on this Postgres; it reads DATABASE_URL.
  database: { default: postgres() },
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  // relkit:create:deployment
});
