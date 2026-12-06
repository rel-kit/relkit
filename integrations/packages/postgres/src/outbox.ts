/**
 * Transactional outbox on a `relkit/database` service. `outbox(context.database).publish(event,
 * payload)` validates the payload against the event contract and writes the envelope and its
 * per-consumer deliveries with one statement through `database.query`, so inside a function it
 * runs in the invocation's transaction and commits or rolls back with the handler's other writes.
 * Consumers run later from the Postgres event provider's loops.
 */
import { raw, sql, type SqlStatement } from "relkit/database";
import type { EventDescriptor, EventPublishOptions, UnknownEventEnvelope } from "relkit/events";
import { createEventEnvelope } from "./events-envelope.js";
import { postgresTables } from "./schema.js";
import type { OutboxDatabase, OutboxOptions, PostgresOutbox } from "./outbox.types.js";
export type * from "./outbox.types.js";

/**
 * Binds the outbox to a database context on the event provider's Postgres database.
 * @param database - `context.database`, `context.databases.<name>` or a `tx` of `transaction`; its
 *   entry must be the Postgres database the event provider reads.
 * @param options - Event profile and table namespace; must match the event provider's.
 * @returns The outbox; `publish` resolves after the statement runs, before the commit.
 * @example
 * ```ts
 * import { outbox } from "@relkit/postgres";
 *
 * // In a handler: the event commits with the order, or neither does.
 * const place = async (database: Parameters<typeof outbox>[0]) =>
 *   outbox(database);
 * console.assert(typeof place === "function");
 * ```
 * @category Events
 * @since 0.13.0
 */
export function outbox(database: OutboxDatabase, options: OutboxOptions = {}): PostgresOutbox {
  if (database === null || typeof database !== "object" || typeof database.query !== "function")
    throw new TypeError(
      "outbox takes a database context of relkit/database, such as context.database",
    );
  const tables = postgresTables(options);
  return Object.freeze({
    publish: async <Id extends string, Version extends number, Input>(
      event: EventDescriptor<Id, Version, Input>,
      payload: Input,
      publishOptions: EventPublishOptions = {},
    ) => {
      const value = await validated(event, payload);
      const envelope = createEventEnvelope(event.id, event.version, value, publishOptions);
      const profile = event.profile ?? options.profile ?? "default";
      await database.query(statement(tables, profile, envelope));
      return envelope as UnknownEventEnvelope & { readonly eventId: Id; readonly version: Version };
    },
  });
}

/**
 * Validates a payload with the event's Standard Schema.
 * @param event - Event contract.
 * @param payload - Payload to publish.
 * @returns The validated value.
 * @throws TypeError listing the schema issues.
 */
async function validated<Input>(
  event: EventDescriptor<string, number, Input>,
  payload: Input,
): Promise<Input> {
  const result = await event.input["~standard"].validate(payload);
  if (result.issues !== undefined)
    throw new TypeError(
      `Event ${event.id} payload is invalid: ${result.issues.map((issue) => issue.message).join("; ")}`,
    );
  return result.value as Input;
}

/**
 * Builds the outbox-and-fan-out statement, mirroring the provider's publish SQL.
 * @param tables - Namespace tables.
 * @param profile - Event profile.
 * @param envelope - Envelope to persist.
 * @returns The statement.
 */
function statement(
  tables: ReturnType<typeof postgresTables>,
  profile: string,
  envelope: UnknownEventEnvelope,
): SqlStatement {
  return sql`with outbox as (
      insert into ${raw(tables.eventOutbox)} (instance_id, profile, event_id, version, envelope)
      values (${envelope.instanceId}, ${profile}, ${envelope.eventId}, ${envelope.version},
        ${JSON.stringify(envelope)}::text::jsonb)
      returning instance_id)
    insert into ${raw(tables.eventDeliveries)} (instance_id, profile, trigger_id)
    select outbox.instance_id, consumer.profile, consumer.trigger_id
    from outbox, ${raw(tables.eventConsumers)} as consumer
    where consumer.profile = ${profile} and consumer.event_id = ${envelope.eventId}
      and consumer.version = ${envelope.version}`;
}
