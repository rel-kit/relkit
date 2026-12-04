/** Codes reported for platform deploy targets: check rules of the Cloudflare target. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const deployTargetCodes = [
  {
    code: "RELKIT_WORKERS_PROVIDER_UNSUPPORTED",
    title: "Provider does not run on Cloudflare Workers",
    happened:
      "`relkit check` found a wrangler configuration (`wrangler.jsonc`, `wrangler.json` or `wrangler.toml`) in the project and a used provider profile whose provider needs a local filesystem or a long-lived process: the local provider, a job or event provider that needs its own worker process, or no provider at all, which falls back to local state. A Worker has no filesystem, runs only while a request or event is handled, and runs as many isolates as traffic needs.",
    fix: "Select a provider that runs on Workers for the profile, as the message names: the durable Postgres backend from `@relkit/postgres` for jobs and events (the Worker runs them from Cloudflare Queues and Cron Triggers), a Durable Object (`durableObjectRealtime()`) for realtime, a Workers KV binding (`kvBinding()`) or Redis over an `https://` URL for caches, an R2 binding (`r2Binding()`) or S3 for buckets, all from `@relkit/cloudflare` unless noted. Agent state has no Workers provider yet. Or deploy the app to a container target such as Railway and remove the wrangler configuration.",
  },
  {
    code: "RELKIT_WORKERS_SQLITE_UNSUPPORTED",
    title: "SQLite database on Cloudflare Workers",
    happened:
      "`relkit check` found a wrangler configuration in the project and a Drizzle service with the SQLite dialect. SQLite keeps the database in a local file, and a Worker has no filesystem.",
    fix: "Use a Postgres database the Worker can reach with the `pg` Drizzle dialect, for example through Cloudflare Hyperdrive, or deploy the app to a container target such as Railway.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
