/** Application of the editor fixture: two entries for one store, one entry for another. */
import { getRelkit } from "relkit";
import { defineApp, env as binding } from "relkit/config";
import { inngest } from "@relkit/inngest";
import { otlp } from "@relkit/otlp";
import { postgres } from "@relkit/postgres";
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";
import env from "./env.js";

export default defineApp({
  id: "editor-fixture",
  env,
  database: { local: postgres() },
  cache: { default: redis({ url: binding.secret("CACHE_URL") }) },
  storage: { uploads: s3(), archive: s3() },
  providers: { background: inngest() },
  telemetry: {
    redaction: { mode: "development-redacted", maxBytes: 65_536 },
    exporters: { traces: otlp({ endpoint: binding.url("OTLP_ENDPOINT"), serviceName: "fixture" }) },
  },
  server: {
    port: 4000,
    maxBodyBytes: 1_048_576,
    apiDocs: { ui: "scalar" },
    onStart: async () => {
      await getRelkit().functions.orders.createOrder({ orderId: "0", sku: "a", quantity: 1 });
    },
  },
  inspector: { enabled: true },
});
