import type {
  DescriptorBase,
  DescriptorMetadata,
  ConnectionName,
  RemovedOption,
} from "../contracts/index.js";
import type { EventPublishResult, EventRef } from "../functions/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
export type { InferOutput, StandardSchemaV1 } from "../schema/index.js";

/** Published event data without the provider acceptance flag.
 * @example type Created = EventEnvelope<"orders.created", 1, { orderId: string }>
 */
export type EventEnvelope<
  Id extends string = string,
  Version extends number = number,
  Payload = unknown,
> = Omit<EventPublishResult<Id, Version, Payload>, "accepted">;

/** Event data when its contract is not known statically.
 * @example const envelope: UnknownEventEnvelope = received
 */
export type UnknownEventEnvelope = EventEnvelope<string, number, unknown>;

/** Resolves the envelope for a specific event descriptor.
 * @example type CreatedEnvelope = EventEnvelopeFor<typeof created>
 */
export type EventEnvelopeFor<E> =
  E extends EventDescriptor<infer Id, infer Version, infer Input, StandardSchemaV1>
    ? EventEnvelope<Id, Version, Input>
    : UnknownEventEnvelope;

/** Immutable, versioned event contract with no handler or output.
 * @example const created: EventDescriptor<"orders.created", 1, { orderId: string }> = defineEvent(options)
 */
export interface EventDescriptor<
  Id extends string,
  Version extends number,
  Input,
  InputSchema extends StandardSchemaV1 = StandardSchemaV1,
>
  extends DescriptorBase<"event", Id>, EventRef<Id, InputSchema> {
  readonly version: Version;
  readonly input: InputSchema;
  readonly profile?: string;
  readonly sensitiveFields?: readonly string[];
  readonly handler?: never;
  readonly output?: never;
  readonly __input?: Input;
}

/** Event descriptor with erased contract parameters.
 * @example const registry: EventDescriptorAny[] = [created]
 */
export type EventDescriptorAny = EventDescriptor<string, number, unknown, StandardSchemaV1>;

/** Input accepted by the event descriptor factory.
 * @example const options: DefineEventOptions<"orders.created", 1, typeof schema> = { id: "orders.created", input: schema }
 */
export interface DefineEventOptions<
  Id extends string,
  Version extends number,
  InputSchema extends StandardSchemaV1,
> extends DescriptorMetadata {
  /** Unique name of the event; publishers and consumers refer to the event by it. */
  readonly id?: Id;
  /** Version of the event's contract, a positive integer. Defaults to `1`. */
  readonly version?: Version;
  /** Schema of the data sent with the event. */
  readonly input: InputSchema;
  /** The \`database\` entry that serves this feature: the entry \`default\`, or the only one, when
   * omitted. */
  readonly connection?: ConnectionName<"event">;
  /** Removed: name the entry with \`connection\`. */
  readonly profile?: RemovedOption<"profile", "connection">;
  /** Payload fields recorded as `[REDACTED]` in traces and the Inspector; handlers get the values.
   * A name matches a key anywhere in the payload, a dotted path such as `customer.email` from its
   * root. */
  readonly sensitiveFields?: readonly string[];
  /** Not an option of an event: consume the event with `defineEventFunction`. */
  readonly handler?: never;
  /** Not an option of an event: an event returns nothing to its publisher. */
  readonly output?: never;
}
