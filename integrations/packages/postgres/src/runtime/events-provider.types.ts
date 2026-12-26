/** Contracts of the Postgres event provider: options, trigger bindings and the provider surface. */
import type { JsonValue } from "relkit/contracts";
import type { EventProvider, UnknownEventEnvelope } from "relkit/events";
import type { PostgresDatabase, PostgresDatabaseOptions } from "./database.types.js";

/** The trigger binding the runtime registers for each event-only function. */
export interface PostgresEventTrigger {
  readonly id: string;
  readonly eventId: string;
  readonly eventVersion: number;
  /** `durable` triggers get persisted deliveries; `ephemeral` ones run in-process after publish. */
  readonly delivery: "durable" | "ephemeral";
  /** Retry policy: `maxAttempts`, `initialDelayMs`, `maxDelayMs`, `multiplier`, `jitter`. */
  readonly retry?: JsonValue;
  readonly timeoutMs?: number;
  readonly invoke: (
    envelope: UnknownEventEnvelope,
    options?: {
      /** Which try of this delivery it is, counted from 1. */
      readonly attempt?: number;
      readonly replayed?: boolean;
      readonly deadlineMs?: number;
    },
  ) => Promise<JsonValue | void | object>;
}

/** Options for `createPostgresEventProvider`. */
export interface PostgresEventProviderOptions extends Partial<PostgresDatabaseOptions> {
  /** Shared connection owner; when given, `url` is ignored and `close()` leaves it open. */
  readonly database?: PostgresDatabase;
  /** Event provider profile; consumers and deliveries are namespaced by it. Defaults to `default`. */
  readonly profile?: string;
  /** Delivery lease duration in ms; defaults to 30 000. */
  readonly leaseMs?: number;
  /** Idle polling interval of consumer loops in ms; defaults to 1 000. */
  readonly pollIntervalMs?: number;
  /** Run consumer loops in this instance; false for `api`-role instances. Defaults to true. */
  readonly consumers?: boolean;
  /** Prefix of delivery owner tokens. */
  readonly workerId?: string;
}

/** A statement with `?` placeholders and its parameters. */
export interface PublishStatement {
  readonly text: string;
  readonly parameters: readonly (string | number)[];
}

/** The Postgres event provider. */
export interface PostgresEventProvider extends EventProvider {
  readonly database: PostgresDatabase;
  readonly registerContract: (contract: object) => Promise<void>;
  readonly registerTrigger: (binding: PostgresEventTrigger) => Promise<void>;
  /** Runs at most one due delivery per durable consumer; resolves the number delivered. */
  readonly deliverDue: () => Promise<number>;
  /** Starts the consumer loop; idempotent. */
  readonly startConsumers: () => void;
  /** The profile, the `database` entry key the provider runs on. */
  readonly profile: string;
  /**
   * Builds a publication without running it, for a caller that writes it in its own transaction:
   * the envelope and the outbox-and-deliveries statement with `?` placeholders.
   */
  readonly prepare: (
    payload: object | string | number | boolean | null,
    options: Parameters<EventProvider["publish"]>[1],
    context: Parameters<EventProvider["publish"]>[2],
  ) => { readonly envelope: UnknownEventEnvelope; readonly statement: PublishStatement };
  /** Runs the in-process (`ephemeral`) consumers of a publication, after its transaction commits. */
  readonly afterCommit: (envelope: UnknownEventEnvelope) => void;
  readonly close: () => Promise<void>;
}
