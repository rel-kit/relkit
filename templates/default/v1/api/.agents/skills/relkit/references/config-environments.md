# Application configuration and environments

A generated application has two authoring files at its root: `relkit.config.ts` declares topology and runtime policy with `defineApp`, and `src/platform/env.ts` declares application environment values with `defineEnv`. Extend these existing files rather than creating a second application or environment contract.

## `defineEnv`: values for handlers

In `src/platform/env.ts`:

```ts
import { defineEnv, env } from "relkit/config";

export default defineEnv({
  LOG_LEVEL: env.literal("debug", "info", "warn", "error").default("info"),
  DATABASE_PATH: env.string().default(".relkit/app.sqlite"),
  BETTER_AUTH_SECRET: env.secret().requiredIn("production"),
  PUBLIC_ORIGIN: env.url().optional(),
});
```

Builders include `string`, `secret`, `number`, `boolean`, `port`, `url`, `json`, and `literal(...)`. Use `.default(value)` only for intentional safe defaults, `.optional()` for absent values, `.requiredIn("production")` for environment-specific requirements, and `.description(text)` or `.example(value)` for safe metadata. A URL field resolves to a `URL`, a number field to a number, and a Boolean field to a boolean. Do not declare `PORT` or `RELKIT_ENV`; RelKit reserves them.

Pass the definition into `defineApp({ env })`. Functions read the resolved, typed values through `context.env`:

```ts
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export default defineFunction({
  input: z.object({}),
  output: z.object({ level: z.string() }),
  handler: async (_input, context) => ({ level: context.env.LOG_LEVEL }),
});
```

Mark credentials with `env.secret()`; keep actual values outside source control. Secret metadata enables redaction in generated output, diagnostics, telemetry, and Inspector data. Avoid placeholder production secrets or logging resolved secrets.

## `defineApp`: topology and policy

In `relkit.config.ts`, the baseline application contains the environment contract, telemetry redaction and backend settings. Inspection is omitted and disabled:

```ts
import { defineApp } from "relkit/config";
import env from "@app/platform/env.js";

export default defineApp({
  env,
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000, maxBodyBytes: 1_048_576 },
});
```

`defineApp` also accepts `id`, `title`, `description`, `tags`, `check`, and four keys for the services the app connects to. Each is an object of named entries; the key of an entry is its name. Add only the entries the app uses; the base template has none.

| Key         | Entries                                                                          | Serves                                           |
| ----------- | -------------------------------------------------------------------------------- | ------------------------------------------------ |
| `database`  | `postgres()` from `@relkit/postgres`, `sqlite()` from `relkit/database`          | Database services; Postgres also jobs and events |
| `cache`     | `redis()` from `@relkit/redis`                                                   | Caches, realtime channels, agent state           |
| `storage`   | `s3()` from `@relkit/s3`                                                         | Buckets                                          |
| `providers` | job services `inngest()`, `trigger()`; models `langchainModel()`, `aiSdkModel()` | Jobs and schedules; agent models                 |

An application with a database, Redis, object storage and a model:

```ts
import { defineApp } from "relkit/config";
import { postgres } from "@relkit/postgres";
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";
import { langchainModel } from "@relkit/langchain";
import env from "@app/platform/env.js";

export default defineApp({
  env,
  database: { default: postgres() }, // DATABASE_URL
  cache: { default: redis(), live: redis() }, // REDIS_URL; LIVE_REDIS_URL, else REDIS_URL
  storage: { default: s3(), receipts: s3() }, // S3_*; RECEIPTS_S3_*, else S3_*
  providers: { default: langchainModel({ model: "openai:gpt-5" }) },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  server: { port: 3000, maxBodyBytes: 1_048_576 },
});
```

**Variables come from the key.** The entry `default` reads the plain names: `DATABASE_URL` for `postgres()`, `DATABASE_PATH` for `sqlite()`, `REDIS_URL` for `redis()`, and `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` for `s3()`. Any other key of `database`, `cache` or `storage` reads `<KEY>_<NAME>` first and then the plain name, with the key in upper snake case: `agent-workspace` reads `AGENT_WORKSPACE_S3_BUCKET`. Entries of `providers` take no prefix: `inngest()` reads `INNGEST_BASE_URL` (required), `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` and `INNGEST_SERVE_ORIGIN`; `trigger()` reads `TRIGGER_API_URL` (required), `TRIGGER_PROJECT_REF` and `TRIGGER_SECRET_KEY`; a model reads its SDK's own key variable. An option renames one, such as `postgres({ url: binding.secret("MAIN_DB_URL") })` with `env as binding` from `relkit/config`; a binding is not a `context.env` field unless `defineEnv` declares that name too. Do not add these names as required `defineEnv` fields; list them blank in `.env.example`.

**Which entry a feature uses.** A feature takes the entry it names with its `connection` prop, else the entry `default` of its kind, else the only entry of its kind; otherwise `relkit check` fails and lists the names. Caches, channels, buckets, events, event functions, jobs and Drizzle services take `connection`; an agent names its model with `model` and its thread store with `state`. For jobs, a job service in `providers` comes before a Postgres `database` entry, so adding one moves every job that names no connection; a job that must stay on Postgres says `connection: "default"`, and `relkit check` prints `RELKIT_JOBS_SERVICE_SELECTED`. A job service and a Postgres entry may not share a key.

| Feature                                                                      | Needs                                                | Without it                                      |
| ---------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------- |
| Database service                                                             | a `database` entry                                   | check error, unless the service passes `client` |
| Jobs, schedules                                                              | a job service in `providers`, or a Postgres database | check error                                     |
| Event function, durable (default)                                            | a Postgres `database` entry                          | check error                                     |
| Event function, `delivery: "ephemeral"`, and events with no durable function | nothing; runs in process, keeps nothing              | works                                           |
| Caches, channels, agent state                                                | a `cache` entry                                      | check error                                     |
| Buckets                                                                      | a `storage` entry                                    | check error                                     |
| Agents                                                                       | a model in `providers`                               | error, unless the agent brings its own model    |

A missing store is `RELKIT_APP_STORE_REQUIRED`; a named entry that does not exist, or several entries and none `default`, is `RELKIT_PROVIDER_PROFILE_UNKNOWN`; two keys that give one variable prefix are `RELKIT_APP_ENTRY_NAME_CONFLICT`. The key is also the name RelKit stores jobs, event deliveries, channel replay and agent threads under: renaming a key hides data stored under the old name. Sharing one Redis, or one Postgres for jobs and events, is safe; two `storage` entries on one endpoint and bucket stop the start with `RELKIT_STORAGE_SHARED_BUCKET`, and two database services on one database with `RELKIT_DATABASE_SHARED`.

Merge only the needed entries into the existing `defineApp`, preserving its other settings, and install the integration package before importing it (`relkit add cache`, `bucket`, `jobs` and `events` do both). Stable topology belongs in source; machine and secret values belong in environment variables.

Platform fragments may explicitly export server, Inspector, telemetry, or store entries and be imported by `relkit.config.ts`. Unimported files are not autoloaded. Entries open nothing when the config is read; compose one `defineApp`.

CLI `--environment` selects provider configuration; `RELKIT_ENV` selects the application environment. `.env` and `.env.local` supply runtime values according to existing CLI loading; `.env.example` is informational and is not loaded as credentials. `relkit dev` and production use the same connections: there is no local substitute, and a store variable that is unset or blank stops the start with `RELKIT_PROVIDER_ENV_MISSING` (some but not all of one entry's variables: `RELKIT_PROVIDER_ENV_INCOMPLETE`), naming the variables, while `/healthz` stays 503. For development services, run `bun run relkit docker`, then `docker compose up -d`; it writes `compose.yaml` and the values in `.env.local`. See [deployment](deployment.md).

Enable development inspection only when requested with `inspector: { enabled: true }` (or `inspector: true`).
Its authenticated bridge defaults to `127.0.0.1:0`; optional fixed binding uses
`inspector.connection.host/port`. `relkit add inspector` sets this flag and installs
`@relkit/inspector`, which owns its UI (default 3210, `relkit inspector --port`) and local history.
The obsolete `inspector.port` setting is rejected. Installing the tool does not
enable the application bridge; production excludes rich inspection regardless
of this development selection. See [inspection and history](observability-apis.md).

## Inspect and verify environment values

From the generated project root:

```sh
bun run relkit env check
bun run relkit env list
bun run relkit env explain BETTER_AUTH_SECRET
bun run relkit env example
```

`check` validates active values, `list` shows presence/status without printing secrets, `explain` describes one declaration, and `example` renders a safe template. `env example --write --path .env.example` writes it when requested. Use `--environment <name>` with environment-aware CLI commands to select provider configuration; it does not define an application env field. Run `bun run check` and `bun run typecheck` after changing the contract, then exercise the affected runtime path.

For observability settings, see [Observability and tracing](observability-apis.md); for realtime provider behavior, see [Realtime channels](realtime-apis.md).
