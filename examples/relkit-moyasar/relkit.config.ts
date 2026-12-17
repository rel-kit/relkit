/** Runs the package's exported service in a project of its own, for development and tests only. */
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";
import { defineApp } from "relkit/config";
import { sqlite } from "relkit/database";
import { env } from "@app/platform/env.js";

export default defineApp({
  id: "relkit-moyasar",
  env,
  check: { deprecated: "error" },
  database: { default: sqlite() },
  cache: { default: redis() },
  storage: { default: s3() },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
});
