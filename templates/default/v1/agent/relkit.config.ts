/** Selects agent runtime bindings without enabling an inspector tool or bridge. */
import { defineApp } from "relkit/config";
import { redis } from "@relkit/redis";
import env from "@app/platform/env.js";
// relkit:create:deployment-imports

export default defineApp({
  env,
  // Channels and agent threads use this Redis; it reads REDIS_URL.
  cache: { default: redis() },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
  // relkit:create:deployment
});
