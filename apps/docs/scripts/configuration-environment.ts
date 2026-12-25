/**
 * The environment variables RelKit and its integrations read, for the configuration file
 * reference. Each entry names the source file that reads it; update the entry with that file.
 * Files under `packages/cli/src/commands/build-server-*` are templates of the built server.
 */

/** One environment variable. */
export interface EnvironmentVariable {
  readonly name: string;
  readonly purpose: string;
  readonly defaultValue: string;
  /** Repository-relative files that read the variable. */
  readonly readIn: readonly string[];
}

const server = "packages/cli/src/commands";
const runtime = "packages/relkit/src/engine/server-runtime/runtime-environment.ts";

/** Variables in reading order: server, runtime, development, then connections. */
export const environmentVariables: readonly EnvironmentVariable[] = [
  {
    name: "PORT",
    purpose:
      "Port the server listens on. It overrides `server.port`; a `--port` flag overrides it.",
    defaultValue: "`server.port`, then `3000`",
    readIn: [`${server}/build-server-http.ts`, `${server}/ports.ts`],
  },
  {
    name: "RELKIT_HOSTNAME",
    purpose: "Address the server binds to.",
    defaultValue: "`0.0.0.0`",
    readIn: [`${server}/build-server-http.ts`],
  },
  {
    name: "RELKIT_ENV",
    purpose:
      "The mode: `development`, `test` or `production`. Any other value falls back to `NODE_ENV`.",
    defaultValue: "None; `relkit start` sets `production`",
    readIn: [`${server}/build-server-bootstrap.ts`, runtime],
  },
  {
    name: "NODE_ENV",
    purpose:
      "Read when `RELKIT_ENV` holds no mode: `production` means production, anything else development. Also selects the `.env` files `relkit dev` loads.",
    defaultValue: "None",
    readIn: [`${server}/build-server-bootstrap.ts`, `${server}/dev-environment-files.ts`],
  },
  {
    name: "RELKIT_WORKER_ROLE",
    purpose: "`api` serves requests only; `worker` also runs jobs, schedules and event consumers.",
    defaultValue: "`worker`",
    readIn: [
      `${server}/build-server-native-worker.ts`,
      "integrations/packages/postgres/src/runtime/integration.ts",
    ],
  },
  {
    name: "RELKIT_TRUST_PROXY",
    purpose: "When `1`, the request scheme comes from the `X-Forwarded-Proto` header.",
    defaultValue: "Off",
    readIn: [`${server}/build-server-http.ts`],
  },
  {
    name: "RELKIT_ALLOWED_ORIGINS",
    purpose: "Comma-separated origins the server accepts cross-origin requests from.",
    defaultValue: "None",
    readIn: [`${server}/build-server-registration.ts`],
  },
  {
    name: "RELKIT_PUBLIC_ROOT",
    purpose: "Folder of static files the server serves.",
    defaultValue: "`public` beside the build output",
    readIn: [`${server}/build-server-http-options.ts`],
  },
  {
    name: "RELKIT_INTERNAL_ENDPOINT_TOKEN",
    purpose:
      "Bearer token that internal endpoints, such as jobs administration, require. `relkit jobs` sends it.",
    defaultValue: "None",
    readIn: [`${server}/build-server-http-options.ts`, `${server}/jobs-http.ts`],
  },
  {
    name: "RELKIT_JOBS_CURSOR_SECRET",
    purpose: "Key that signs the page cursors of job listings.",
    defaultValue: "The graph hash",
    readIn: [`${server}/build-server-http-options.ts`],
  },
  {
    name: "RELKIT_DRAIN_TIMEOUT_MS",
    purpose: "Milliseconds that in-flight work gets to finish at shutdown.",
    defaultValue: "`60000`",
    readIn: [runtime],
  },
  {
    name: "RELKIT_TELEMETRY_FLUSH_TIMEOUT_MS",
    purpose: "Milliseconds telemetry gets to flush at shutdown, up to 300,000.",
    defaultValue: "`1000`; `relkit dev` sets `15000`",
    readIn: [runtime],
  },
  {
    name: "RELKIT_PROVIDER_READY_DELAY_MS",
    purpose: "Milliseconds to wait before the providers are reported ready.",
    defaultValue: "`0`",
    readIn: [runtime],
  },
  {
    name: "RELKIT_OBSERVABILITY_ROOT",
    purpose: "Folder of the local telemetry store.",
    defaultValue: "`.relkit/observability`",
    readIn: [`${server}/build-server-telemetry.ts`],
  },
  {
    name: "RELKIT_TELEMETRY_URL, RELKIT_TELEMETRY_TOKEN",
    purpose:
      "Address and token of a remote telemetry store. Used outside production, and only when both are set.",
    defaultValue: "None",
    readIn: [`${server}/build-server-telemetry.ts`],
  },
  {
    name: "RELKIT_DEV_LOGS",
    purpose: "When `1`, logs every level and shows error detail outside production.",
    defaultValue: "Off; `relkit dev` sets `1`",
    readIn: [`${server}/build-server-application.ts`, `${server}/build-server-http.ts`],
  },
  {
    name: "RELKIT_DEV_RELOAD",
    purpose: "When `1` outside production, handlers reload without a restart.",
    defaultValue: "Off; `relkit dev` sets `1`",
    readIn: [`${server}/build-server-application.ts`],
  },
  {
    name: "RELKIT_DEV_TYPECHECK",
    purpose: "`0` turns off the type check that `relkit dev` runs beside the server.",
    defaultValue: "On",
    readIn: [`${server}/dev-command-session.ts`],
  },
  {
    name: "DATABASE_URL",
    purpose: "Postgres connection URL of a `postgres()` entry.",
    defaultValue: "None; required",
    readIn: ["integrations/packages/postgres/src/providers.ts"],
  },
  {
    name: "DATABASE_PATH",
    purpose: "File of a SQLite database.",
    defaultValue: "None; required",
    readIn: ["packages/relkit/src/database/sqlite.ts"],
  },
  {
    name: "MYSQL_URL",
    purpose: "MySQL connection URL.",
    defaultValue: "None; required",
    readIn: ["integrations/packages/mysql/src/providers.ts"],
  },
  {
    name: "MONGO_URL",
    purpose: "MongoDB connection string.",
    defaultValue: "None; required",
    readIn: ["integrations/packages/mongodb/src/providers.ts"],
  },
  {
    name: "REDIS_URL",
    purpose: "Redis URL of a `redis()` entry, for caches, realtime channels and agent state.",
    defaultValue: "None; required",
    readIn: ["integrations/packages/redis/src/redis.ts"],
  },
  {
    name: "S3_ENDPOINT, S3_BUCKET, S3_REGION",
    purpose: "Endpoint, bucket name and region of an `s3()` entry.",
    defaultValue: "None; required unless passed to `s3()`",
    readIn: ["integrations/packages/s3/src/s3.ts"],
  },
  {
    name: "S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY",
    purpose: "Static credentials of an `s3()` entry.",
    defaultValue: "None; optional",
    readIn: ["integrations/packages/s3/src/s3.ts"],
  },
  {
    name: "AWS_CONTAINER_CREDENTIALS_RELATIVE_URI, AWS_CONTAINER_AUTHORIZATION_TOKEN",
    purpose: "Container credentials an `s3()` entry uses when it has no static credentials.",
    defaultValue: "None; optional",
    readIn: ["integrations/packages/s3/src/runtime/signing.ts"],
  },
  {
    name: "INNGEST_BASE_URL",
    purpose: "Address of the Inngest server of an `inngest()` entry.",
    defaultValue: "None; required",
    readIn: ["integrations/packages/inngest/src/index.ts"],
  },
  {
    name: "INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY, INNGEST_SERVE_ORIGIN",
    purpose: "Event key, signing key and serve origin of an `inngest()` entry.",
    defaultValue: "None; optional",
    readIn: ["integrations/packages/inngest/src/index.ts"],
  },
  {
    name: "TRIGGER_API_URL",
    purpose: "Address of the Trigger.dev API of a `trigger()` entry.",
    defaultValue: "None; required",
    readIn: ["integrations/packages/trigger/src/index.ts"],
  },
  {
    name: "TRIGGER_PROJECT_REF, TRIGGER_SECRET_KEY",
    purpose: "Project reference and secret key of a `trigger()` entry.",
    defaultValue: "None; optional",
    readIn: ["integrations/packages/trigger/src/index.ts"],
  },
  {
    name: "RESEND_API_KEY",
    purpose: "API key of a `resend()` entry.",
    defaultValue: "None; required unless passed to `resend()`",
    readIn: ["integrations/packages/resend/src/resend.ts"],
  },
  {
    name: "USESEND_API_KEY, USESEND_URL",
    purpose: "API key and self-hosted address of a `usesend()` entry.",
    defaultValue: "None; the key is required, the address defaults to the hosted service",
    readIn: ["integrations/packages/usesend/src/usesend.ts"],
  },
  {
    name: "SES_REGION, SES_ACCESS_KEY_ID, SES_SECRET_ACCESS_KEY",
    purpose: "Region and credentials of an `ses()` entry.",
    defaultValue: "None; required unless passed to `ses()`",
    readIn: ["integrations/packages/ses/src/ses.ts"],
  },
  {
    name: "FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY",
    purpose: "Firebase project and service account of an `fcm()` entry.",
    defaultValue: "None; required unless passed to `fcm()`",
    readIn: ["integrations/packages/fcm/src/fcm.ts"],
  },
  {
    name: "ONESIGNAL_APP_ID, ONESIGNAL_API_KEY, ONESIGNAL_IDENTITY_KEY",
    purpose: "App, app API key and identity key of a `onesignal()` entry.",
    defaultValue:
      "None; required unless passed to `onesignal()`. The identity key is not read with `identityKey: false`",
    readIn: ["integrations/packages/onesignal/src/onesignal.ts"],
  },
];
