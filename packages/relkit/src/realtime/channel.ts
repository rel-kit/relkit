import { createUnboundIdentity } from "../invocation/index.js";
import { createDescriptorBase, deepFreeze, isDescriptor, normalizeId } from "../contracts/index.js";
import type { DependencyNameValidation } from "../functions/dependency-names.types.js";
import type { DeclaredClientList } from "../routes/declared-clients.types.js";
import type { InferOutput, StandardSchemaV1 } from "../schema/index.js";
import { Effect, Result } from "effect";
import type {
  ChannelClientPolicy,
  ChannelDescriptor,
  ChannelDescriptorAny,
  ChannelGuard,
  ChannelGuardContext,
  ChannelPresence,
  DefineChannelOptions,
} from "./channel.types.js";
import { copyChannelDependenciesEffect } from "./channel-dependencies.js";
import {
  assertChannelSchemaEffect,
  copyChannelEventsEffect,
  isChannelSchemaEffect,
  isRecordEffect,
} from "./channel-validation.js";
import {
  copyChannelClientEffect,
  copyChannelPresenceEffect,
  copyChannelReplayEffect,
} from "./channel-policy.js";
import { ChannelValidationError } from "./realtime-errors.js";
import { observeRealtime } from "./realtime-observability.js";
import { getChannelPresenceEffect, triggerChannelEffect } from "./channel-operations.js";
import { keepDefinition, keepingDefinitions } from "../invocation/kept-definition.js";
export type * from "./channel.types.js";
export type * from "./channel-client.types.js";
export { getChannelPresenceEffect, triggerChannelEffect };
/** Constructs a typed channel descriptor through validated Effect operations.
 * @param options - Authored channel options.
 * @returns An Effect of the frozen descriptor or ChannelValidationError.
 * @example Effect.runSync(defineChannelEffect({ id: "news", params: schema, events: { posted: schema } }));
 */
export const defineChannelEffect = keepingDefinitions(
  Effect.fn("Realtime.defineChannel")(
    function* <
      const Id extends string,
      const ParamsSchema extends StandardSchemaV1,
      const Events extends Readonly<Record<string, StandardSchemaV1>>,
      const Client extends
        | ChannelClientPolicy<
            ChannelGuard<InferOutput<ParamsSchema>, ChannelGuardContext<Dependencies>>
          >
        | undefined,
      const Presence extends ChannelPresence<InferOutput<ParamsSchema>> | undefined = undefined,
      const Dependencies extends DeclaredClientList | undefined = undefined,
    >(
      options: DefineChannelOptions<Id, ParamsSchema, Events, Client, Presence, Dependencies> &
        DependencyNameValidation<NoInfer<Dependencies>>,
    ) {
      if (!(yield* isRecordEffect(options)))
        return yield* Effect.fail(
          new ChannelValidationError({
            operation: "channel.define",
            reason: "Channel options must be an object",
          }),
        );
      yield* assertChannelSchemaEffect(options.params, "params");
      const events = yield* copyChannelEventsEffect(options.events);
      const client = yield* copyChannelClientEffect(options.client);
      const dependencies = yield* copyChannelDependenciesEffect(options.dependencies, client);
      const presence = yield* copyChannelPresenceEffect(options.presence, client);
      if (Reflect.ownKeys(events).length === 0 && presence === undefined)
        return yield* Effect.fail(
          new ChannelValidationError({
            operation: "channel.define",
            reason: "A channel without events must declare presence",
          }),
        );
      if (Object.hasOwn(options, "profile"))
        return yield* Effect.fail(
          new ChannelValidationError({
            operation: "channel.define",
            reason: '"profile" is not a defineChannel option. Use connection.',
          }),
        );
      const profile =
        options.connection === undefined
          ? undefined
          : yield* Effect.try({
              try: () => normalizeId(options.connection as string),
              catch: (error) =>
                new ChannelValidationError({
                  operation: "channel.define",
                  reason: error instanceof Error ? error.message : "Invalid profile",
                }),
            });
      const replay = yield* copyChannelReplayEffect(options.replay);
      const descriptor = yield* Effect.try({
        try: () => ({
          ...createDescriptorBase(
            "channel",
            (options.id ?? createUnboundIdentity()) as Id,
            options,
          ),
          params: options.params,
          events,
          ...(profile === undefined ? {} : { profile }),
          ...(client === undefined ? {} : { client }),
          ...(dependencies === undefined ? {} : { dependencies }),
          ...(replay === undefined ? {} : { replay }),
          ...(presence === undefined ? {} : { presence }),
        }),
        catch: (error) =>
          new ChannelValidationError({
            operation: "channel.define",
            reason: error instanceof Error ? error.message : "Invalid channel descriptor",
          }),
      });
      return deepFreeze(descriptor) as unknown as ChannelDescriptor<
        Id,
        ParamsSchema,
        Events,
        Client,
        Presence
      >;
    },
    (effect) => observeRealtime("channel.define", effect),
  ),
  () => defineChannel,
);
/** Defines a typed channel for validated backend publication and observation.
 * @param options - Authored schema, event, policy, presence and dependency options.
 * @returns A frozen channel descriptor.
 * @throws TypeError for invalid channel options.
 * @example
 * ```ts
 * import { defineChannel } from "relkit/realtime";
 * import { s } from "relkit/schema";
 * const alerts = defineChannel({
 *   id: "alerts", params: s.object({}), events: { posted: s.string() },
 * });
 * ```
 * @category Realtime
 * @since 0.4.0
 */
export function defineChannel<
  const Id extends string,
  const ParamsSchema extends StandardSchemaV1,
  const Events extends Readonly<Record<string, StandardSchemaV1>>,
  const Client extends
    | ChannelClientPolicy<
        ChannelGuard<InferOutput<ParamsSchema>, ChannelGuardContext<Dependencies>>
      >
    | undefined,
  const Presence extends ChannelPresence<InferOutput<ParamsSchema>> | undefined = undefined,
  const Dependencies extends DeclaredClientList | undefined = undefined,
>(
  options: DefineChannelOptions<Id, ParamsSchema, Events, Client, Presence, Dependencies> &
    DependencyNameValidation<NoInfer<Dependencies>>,
): ChannelDescriptor<Id, ParamsSchema, Events, Client, Presence> {
  const result = Effect.runSync(
    Effect.result(
      defineChannelEffect<Id, ParamsSchema, Events, Client, Presence, Dependencies>(options),
    ),
  );
  if (Result.isFailure(result)) throw new TypeError(result.failure.reason);
  return keepDefinition(result.success, defineChannel, options);
}
/** Checks for a channel descriptor in the Effect path.
 * @param value - Candidate descriptor.
 * @returns An Effect of a boolean with no typed error.
 * @example Effect.runSync(isChannelDescriptorEffect(channel));
 */
export const isChannelDescriptorEffect = Effect.fn("Realtime.isChannelDescriptor")(
  function* (value: unknown) {
    if (!isDescriptor(value, "channel") || !(yield* isRecordEffect(value))) return false;
    return yield* isChannelSchemaEffect((value as unknown as Record<PropertyKey, unknown>).params);
  },
  (effect) => observeRealtime("channel.isDescriptor", effect),
);
/** Checks for a channel descriptor.
 * @param value - Candidate descriptor.
 * @returns Whether the value is a channel descriptor.
 * @example isChannelDescriptor(channel);
 */
export function isChannelDescriptor(value: unknown): value is ChannelDescriptorAny {
  return Effect.runSync(isChannelDescriptorEffect(value));
}
