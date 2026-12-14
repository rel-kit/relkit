/**
 * Copies a channel's `dependencies` when the channel is defined (design D9): lists of names by kind,
 * checked by the same rules as the lists of middleware and raw routes. Only the `authorize` guard
 * receives their clients, so a channel without a guard cannot declare them. `defineChannel` stores the
 * frozen copy on the descriptor; the realtime runtime builds the clients from it and the compiler reads
 * it for graph edges. Runs inside the observed `channel.define` operation.
 */
import { Effect } from "effect";
import { declaredClientList } from "../routes/declared-clients.js";
import type { DeclaredClientList } from "../routes/declared-clients.types.js";
import type { ChannelClientPolicy, ChannelGuard } from "./channel.types.js";
import { ChannelValidationError } from "./realtime-errors.js";

/**
 * Checks and copies the authored lists.
 * @param value - The authored `dependencies`, or undefined.
 * @param client - The channel's copied client policy.
 * @returns An Effect of the frozen lists, or undefined when none are declared; fails with
 * ChannelValidationError for a malformed list or a channel without an `authorize` guard.
 * @example Effect.runSync(copyChannelDependenciesEffect({ databases: ["database"] }, { authorize }));
 */
export const copyChannelDependenciesEffect = Effect.fn("Realtime.copyChannelDependencies")(
  function* (
    value: DeclaredClientList | undefined,
    client: ChannelClientPolicy<ChannelGuard> | undefined,
  ) {
    if (value === undefined) return undefined;
    if (client === undefined || client.authorize === undefined)
      return yield* Effect.fail(
        new ChannelValidationError({
          operation: "channel.define",
          reason: "dependencies need a client.authorize guard, the only code that receives them",
        }),
      );
    return yield* Effect.try({
      try: () => declaredClientList(value),
      catch: (error) =>
        new ChannelValidationError({
          operation: "channel.define",
          reason: error instanceof Error ? error.message : "Invalid channel dependencies",
          cause: error,
        }),
    });
  },
);
