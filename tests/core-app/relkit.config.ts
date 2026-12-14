/**
 * The Core application: every Core runtime feature, served on each Tier 1 runtime. Events, jobs
 * and schedules run on Postgres; caches, realtime and agent state on Redis; buckets on S3.
 */
import { defineApp, defineEnv, envVar } from "relkit/config";
import { sqlite } from "relkit/database";
import { postgres } from "@relkit/postgres";
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";

export default defineApp({
  id: "core-app",
  env: defineEnv({
    BETTER_AUTH_SECRET: envVar.secret(),
    BETTER_AUTH_URL: envVar.url(),
    CORE_GREETING: envVar.string().default("Hello"),
  }),
  // Events, jobs and schedules run on `default`; the auth tables on `auth`, which reads
  // AUTH_DATABASE_PATH, then DATABASE_PATH.
  database: { default: postgres({ url: envVar.secret("CORE_POSTGRES_URL") }), auth: sqlite() },
  cache: { default: redis({ url: envVar.secret("CORE_REDIS_URL") }) },
  storage: {
    default: s3({
      endpoint: envVar.url("CORE_S3_ENDPOINT"),
      bucketName: envVar.string("CORE_S3_BUCKET"),
      region: envVar.string("CORE_S3_REGION"),
      credentials: {
        accessKeyId: envVar.secret("CORE_S3_ACCESS_KEY_ID"),
        secretAccessKey: envVar.secret("CORE_S3_SECRET_ACCESS_KEY"),
      },
      forcePathStyle: true,
    }),
  },
  // The kept dotted IDs stay warnings; any other earlier form fails the check.
  check: { deprecated: "error", idFormat: "warn" },
  inspector: { enabled: true },
  server: { port: 3000, apiDocs: { enabledInProduction: true } },
});
