/** Adds the Redis cache entry that realtime channels use to the api template's configuration. */
import { defineApp } from "relkit/config";
import { redis } from "@relkit/redis";
import { env } from "./src/platform/env.js";

export default defineApp({
  id: "my-app",
  env,
  cache: { default: redis() },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000, maxBodyBytes: 1_048_576, apiDocs: { ui: "scalar" } },
});
