/** Authoring contracts for the Postgres `database` entry of `defineApp`. */
import type { JobsServiceOptions } from "relkit/jobs";
import type { BindingValueRef } from "relkit/provider";
import type { PostgresTableOptions } from "./schema.types.js";

/** A connection string given inline or as an environment binding. */
export type PostgresUrlInput =
  | string
  | BindingValueRef<string, string, "string">
  | BindingValueRef<string, string, "secret-string">;

/** Connection and table settings of the entry. */
export interface PostgresConnectionOptions extends PostgresTableOptions {
  /** Postgres connection string. Without it, the entry reads `DATABASE_URL`, or
   * `<KEY>_DATABASE_URL` then `DATABASE_URL` for a key other than `default`. */
  readonly url?: PostgresUrlInput;
}

/** Lease and polling of the workers that run jobs or deliver events. */
export interface PostgresTimingOptions {
  /** How long a worker owns a leased run or delivery before another may take it, in ms. */
  readonly leaseMs?: number;
  /** How often idle workers look for due work, in ms. */
  readonly pollIntervalMs?: number;
}

/** Options of the jobs the entry runs: timing plus the common jobs service options. */
export interface PostgresJobOptions extends PostgresTimingOptions, JobsServiceOptions {}

/** Options of the durable events the entry delivers. */
export interface PostgresEventOptions extends PostgresTimingOptions {}

/** Options for `postgres()`. */
export interface PostgresOptions extends PostgresConnectionOptions {
  /**
   * The pool of the database service: at most `max` connections. Jobs and events on this entry
   * keep a pool of their own, so the entry opens up to both sizes together.
   */
  readonly pool?: { readonly max?: number };
  /** Timing and limits of the jobs and schedules this entry runs. */
  readonly jobs?: PostgresJobOptions;
  /** Timing of the durable events this entry delivers. */
  readonly events?: PostgresEventOptions;
}
