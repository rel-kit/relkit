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
] as const satisfies readonly DiagnosticCodeEntry[];
