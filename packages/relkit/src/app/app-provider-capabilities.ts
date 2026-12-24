/** Provider capabilities the entries of an application normalize into. `database` holds the
 * connection of each `database` entry; the others are the capabilities features bind to. */
export const APP_PROVIDER_CAPABILITIES = [
  "bucket",
  "cache",
  "database",
  "job",
  "event",
  "model",
  "realtime",
  "agent-state",
  "email",
  "push",
] as const;
