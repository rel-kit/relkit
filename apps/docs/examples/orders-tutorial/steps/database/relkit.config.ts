/** The starter's backend settings plus the tutorial's SQLite database, which reads DATABASE_PATH. */
import { defineApp } from "relkit/config";
import { sqlite } from "relkit/database";
import { env } from "@app/platform/env.js";

export default defineApp({
  env,
  // The database service opens this SQLite file; sqlite() reads DATABASE_PATH.
  database: { default: sqlite() },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
});
