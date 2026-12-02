/**
 * The Core application: every Core runtime feature, served on each Tier 1 runtime. Events, jobs,
 * realtime and agent state use the local providers; the scheduled job uses Postgres, and the cache
 * and the bucket use Redis and S3, the Core providers an application can select for them.
 */
import { defineApp, defineEnv, env } from "relkit/config";
import { localAgentState, localEvent, localJob, localRealtime } from "@relkit/local";
import { postgresJob } from "@relkit/postgres";
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";

export default defineApp({
  id: "core-app",
  env: defineEnv({
    DATABASE_PATH: env.string().default(".relkit/core-app.sqlite"),
    BETTER_AUTH_SECRET: env.secret(),
    BETTER_AUTH_URL: env.url(),
    CORE_GREETING: env.string().default("Hello"),
  }),
  event: localEvent(),
  jobs: {
    default: localJob(),
    scheduled: postgresJob({ url: env.secret("CORE_POSTGRES_URL") }),
  },
  cache: redis({ url: env.secret("CORE_REDIS_URL") }),
  bucket: s3({
    endpoint: env.url("CORE_S3_ENDPOINT"),
    bucketName: env.string("CORE_S3_BUCKET"),
    region: env.string("CORE_S3_REGION"),
    credentials: {
      accessKeyId: env.secret("CORE_S3_ACCESS_KEY_ID"),
      secretAccessKey: env.secret("CORE_S3_SECRET_ACCESS_KEY"),
    },
    forcePathStyle: true,
  }),
  realtime: localRealtime(),
  "agent-state": localAgentState(),
  defaults: {
    event: "default",
    jobs: "default",
    cache: "default",
    bucket: "default",
    realtime: "default",
    "agent-state": "default",
  },
  inspector: { enabled: true },
  server: { port: 3000, apiDocs: { enabledInProduction: true } },
});
