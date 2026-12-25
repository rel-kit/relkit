/** The entry keys of `defineApp`, the capabilities each holds, and the keys they replace. */
import type { NormalizedProviderProfiles } from "../provider/index.js";

/** The keys of `defineApp` that hold named entries, in normalization order. */
export const APP_ENTRY_STORES = ["database", "cache", "storage", "providers"] as const;

/** One key of `defineApp` that holds named entries. */
export type AppEntryStore = (typeof APP_ENTRY_STORES)[number];

/** The capabilities whose adapters each entry key accepts. Roles of an adapter follow it. */
export const STORE_CAPABILITIES: Readonly<Record<AppEntryStore, readonly string[]>> = {
  database: ["database"],
  cache: ["cache", "realtime", "agent-state"],
  storage: ["bucket"],
  providers: ["job", "model", "email", "push"],
};

/** Each removed `defineApp` key, with the sentence that names its replacement. */
export const REMOVED_APP_KEYS: Readonly<Record<string, string>> = {
  bucket: "Buckets use storage: { default: s3() }.",
  jobs: "Jobs use database: { default: postgres() }, or a job service in providers.",
  event: "Events use database: { default: postgres() }.",
  realtime: "Channels use cache: { default: redis() }.",
  "agent-state": "Agent state uses cache: { default: redis() }.",
  model: "Models go in providers, such as providers: { ai: { default: langchainModel({ … }) } }.",
  defaults:
    'A feature uses the entry "default" of its kind, or the only one; name another with connection.',
  deployment: "No deploy targets are left; run `relkit docker` for the image files.",
  email:
    "Email services are entries of providers, such as providers: { email: { default: resend() } }.",
  push: "Push services are entries of providers, such as providers: { push: { default: fcm() } }.",
};

/** The result of normalizing the entry keys of `defineApp`. */
export interface NormalizedAppEntries {
  /** Normalized profiles by capability, with each entry key as a profile name. */
  readonly profiles: Readonly<Partial<Record<string, NormalizedProviderProfiles>>>;
  /** The capabilities each entry serves, by store and key; the entries of a `providers` category
   * under `providers.<category>`. */
  readonly entries: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  /** The profile a feature that names none uses, per capability. */
  readonly defaults: Readonly<Record<string, string>>;
}

/**
 * Upper-cases an entry key and turns every other character into `_`.
 * @param key - The entry key, such as `agent-workspace`.
 * @returns The variable prefix, such as `AGENT_WORKSPACE`.
 */
export function upperSnake(key: string): string {
  return key.toUpperCase().replace(/[^A-Z0-9]/g, "_");
}
