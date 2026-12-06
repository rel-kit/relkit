/** Contracts of the transactional outbox on a `relkit/database` service. */
import type { SqlStatement } from "relkit/database";
import type { EventDescriptor, EventPublishOptions, UnknownEventEnvelope } from "relkit/events";
import type { PostgresTableOptions } from "./schema.types.js";

/** A database context of `relkit/database`: `context.database`, `context.databases.<name>` or a `tx`. */
export interface OutboxDatabase {
  readonly query: (statement: SqlStatement) => Promise<unknown>;
}

/** Outbox settings; they must match the event provider's profile and tables. */
export interface OutboxOptions extends PostgresTableOptions {
  /** Event profile used when the event contract names none; defaults to `default`. */
  readonly profile?: string;
}

/** The outbox bound to one database context. */
export interface PostgresOutbox {
  /**
   * Writes one event in the context's transaction.
   * @param event - Event contract; the payload is validated against its schema.
   * @param payload - Event payload.
   * @param options - Optional ordering key and attributes.
   * @returns The persisted envelope; consumers see it only once the transaction commits.
   */
  readonly publish: <Id extends string, Version extends number, Input>(
    event: EventDescriptor<Id, Version, Input>,
    payload: Input,
    options?: EventPublishOptions,
  ) => Promise<UnknownEventEnvelope & { readonly eventId: Id; readonly version: Version }>;
}
