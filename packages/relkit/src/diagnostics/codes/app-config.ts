/** Codes reported for the stores and providers of `defineApp`. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const appConfigCodes = [
  {
    code: "RELKIT_APP_ENTRY_NAME_CONFLICT",
    title: "Two defineApp entries would share a name",
    happened:
      "Two entries of `database`, `cache` or `storage` have keys that give one variable prefix, such as `live-feed` and `live_feed`, so both would read `LIVE_FEED_*`. Or a job service in `providers` has the key of a Postgres `database` entry, so `connection` on a job could not tell them apart. Or two `providers` entries of one function have no options and would read the same variables.",
    fix: "Rename one of the two entries the message names, or pass the variable names of one as options. A job service and a Postgres entry need different keys, for example `providers: { inngest: inngest() }` beside `database: { default: postgres() }`.",
  },
  {
    code: "RELKIT_APP_STORE_REQUIRED",
    title: "A feature needs a store the application does not declare",
    happened:
      'A feature uses a store that no `defineApp` entry provides: a cache, channel or agent state needs `cache`, a bucket needs `storage`, a durable event function or a job needs a Postgres `database` (a job may use a job service in `providers` instead), a database service without `client` needs `database`, and an agent without its own model needs a model in `providers`. No local provider stands in for a missing store, so `relkit dev` and `relkit build` stop too. An event with no durable function and an ephemeral event function need no store.',
    fix: 'Add the entry the message names, such as `cache: { default: redis() }` or `database: { default: postgres() }`. For an event function that may lose deliveries, `delivery: "ephemeral"` needs no store.',
  },
  {
    code: "RELKIT_JOBS_SERVICE_SELECTED",
    title: "Jobs run on a job service, not on the Postgres database",
    happened:
      "A job service in `providers`, such as `inngest()`, takes every job that names no connection, and the application also has a Postgres `database` entry. Those jobs and their schedules run on the job service; runs already stored in Postgres stay there. `relkit check` and startup print this as information, not as a warning.",
    fix: 'Nothing, if the job service should run them. A job that must stay on the database names it, such as `connection: "default"`.',
  },
] as const satisfies readonly DiagnosticCodeEntry[];
