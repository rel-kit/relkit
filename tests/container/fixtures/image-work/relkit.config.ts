/** The api template with one Postgres database, which runs its job, event function and schedule. */
import { defineApp } from "relkit/config";
import { postgres } from "@relkit/postgres";
import { env } from "@app/platform/env.js";

export default defineApp({
  env,
  database: { default: postgres() },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
});
