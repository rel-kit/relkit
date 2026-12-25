/** Codes reported for the stores and providers of `defineApp`. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const appConfigCodes = [
  {
    code: "RELKIT_APP_ENTRY_NAME_CONFLICT",
    title: "Two defineApp entries would share a name",
    happened:
      "Two entries of `database`, `cache` or `storage` have keys that give one variable prefix, such as `live-feed` and `live_feed`, so both would read `LIVE_FEED_*`. Or a job service in `providers` has the key of a Postgres `database` entry, so `connection` on a job could not tell them apart. Or two `providers` entries of one function without options, in any of its categories, have keys that give one prefix.",
    fix: "Rename one of the two entries the message names, or pass the variable names of one as options. A job service and a Postgres entry need different keys, for example `providers: { jobs: { inngest: inngest() } }` beside `database: { default: postgres() }`.",
  },
  {
    code: "RELKIT_PROVIDER_CATEGORY",
    title: "A providers entry is in the wrong place",
    happened:
      "An adapter sits in a category of `providers` that does not hold its kind, such as `inngest()` under `email`. Or a key of `providers` holds entries but is not a category: the categories are `ai` for models, `jobs` for job services and `email` for email services. Or one `providers` object mixes the two forms: an adapter under one key and a category under another.",
    fix: "Move the entry into the category the message names, such as `providers: { jobs: { main: inngest() } }`. Write every entry in its category; the earlier flat map, with no category, also works but is deprecated.",
  },
  {
    code: "RELKIT_CONNECTION_REQUIRED",
    title: "A feature needs a connection",
    happened:
      "Two or more entries can serve a feature, none is keyed `default`, and the feature names none with `connection`. A feature uses the entry its `connection` names, else the entry `default` that can serve it, else the only entry that can. The rule is the same for `database`, `cache`, `storage` and every category of `providers`. For an imported service, several entries can serve a kind its package needs and the `importService` call names none. Before RelKit 1.3 this was reported as `RELKIT_PROVIDER_PROFILE_UNKNOWN`.",
    fix: 'Name one of the entries the message lists with `connection` on the feature, such as `connection: "live"`, or key one entry `default`. For an import, name it in `importService`, such as `cache: "primary"`, or per label, such as `bucket: { receipts: "us" }`.',
  },
  {
    code: "RELKIT_APP_STORE_REQUIRED",
    title: "A feature needs a store the application does not declare",
    happened:
      "A feature uses a store that no `defineApp` entry provides: a cache, channel or agent state needs `cache`, a bucket needs `storage`, a durable event function or a job needs a Postgres `database` (a job may use a job service in `providers` instead), a database service without `client` needs `database`, and an agent without its own model needs a model in `providers`. No local provider stands in for a missing store, so `relkit dev` and `relkit build` stop too. The live inbox of the notifications service is a channel too, so it needs `cache` unless it is off. An event with no durable function and an ephemeral event function need no store. An email needs an email entry in `providers` only in the production check: `relkit dev` and tests store emails in the local outbox.",
    fix: 'Add the entry the message names, such as `cache: { default: redis() }` or `database: { default: postgres() }`. For an event function that may lose deliveries, `delivery: "ephemeral"` needs no store. For the live inbox, `defineNotificationsService({ inbox: { live: false } })` needs no `cache`. For an email, add an email entry such as `providers: { email: { default: resend() } }`.',
  },
  {
    code: "RELKIT_JOBS_SERVICE_SELECTED",
    title: "Jobs run on a job service, not on the Postgres database",
    happened:
      "A job service in `providers`, such as `inngest()`, takes every job that names no connection, and the application also has a Postgres `database` entry. Those jobs and their schedules run on the job service; runs already stored in Postgres stay there. `relkit check` and startup print this as information, not as a warning.",
    fix: 'Nothing, if the job service should run them. A job that must stay on the database names it, such as `connection: "default"`.',
  },
  {
    code: "RELKIT_EMAIL_LOCAL_OUTBOX",
    title: "Emails go to the local outbox in development",
    happened:
      "The application defines an email. `relkit dev` stores every email in the local outbox and sends none, with or without an email entry in `providers`. `relkit check` and startup in development print this as information, not as a warning, and name the entry `--send-emails` would use.",
    fix: "Nothing, if development should not send. To send for real, add an email entry such as `providers: { email: { default: resend() } }` and run `relkit dev --send-emails`.",
  },
  {
    code: "RELKIT_PUSH_LOCAL_OUTBOX",
    title: "Pushes go to the local outbox in development",
    happened:
      "The application defines a notification with `push`. `relkit dev` stores every push in the local outbox and sends none, with or without a push entry in `providers`. A push for a user without a device is stored too, marked as such. `relkit check` and startup in development print this as information, not as a warning, and name the entry `--send-push` would use.",
    fix: "Nothing, if development should not send. To send for real, add an entry under `providers.push` in `relkit.config.ts` and run `relkit dev --send-push`.",
  },
  {
    code: "RELKIT_PROVIDER_ENV_MISSING",
    title: "A store has none of its variables",
    happened:
      "The application uses a store whose connection variables are all unset or empty, such as `REDIS_URL` for `cache: { default: redis() }`. `relkit dev` and a production server read the same variables, and nothing local stands in for a missing one, so the server does not become ready. The message lists every store and the names it reads, never their values.",
    fix: "Set the variables the message names. In development, run `relkit docker`, then `docker compose up -d`; the values are in `.env.local`. In production, set them on the host.",
  },
  {
    code: "RELKIT_PROVIDER_ENV_INCOMPLETE",
    title: "A store has only some of its variables",
    happened:
      "Some, but not all, of the required connection variables of a store are set, such as `S3_ENDPOINT` without `S3_BUCKET` and `S3_REGION`. The server does not become ready. The message names the missing variables, never the values of the set ones.",
    fix: "Set the variables the message names, or remove the ones set by mistake so that the store reads its entry's names consistently.",
  },
  {
    code: "RELKIT_STORAGE_SHARED_BUCKET",
    title: "Two storage entries use one bucket",
    happened:
      "Two `storage` entries resolve to the same endpoint and bucket, usually because a named entry's own `<KEY>_S3_BUCKET` is unset and it fell back to `S3_BUCKET`. Their objects would mix, so the start stops.",
    fix: "Set the variable the message names to a bucket of its own. `relkit docker` writes one bucket folder per entry for development.",
  },
  {
    code: "RELKIT_DATABASE_SHARED",
    title: "Two database services use one database",
    happened:
      "Two database services open from `database` entries that resolve to the same server and database name, or to the same file. Their tables and migrations would mix, so the start stops. Jobs and events may share a database with one database service; they keep their tables under the entry's name.",
    fix: "Set the variable the message names, such as `ANALYTICS_DATABASE_URL`, so that each service has its own database, or give one service its own entry with `connection`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
