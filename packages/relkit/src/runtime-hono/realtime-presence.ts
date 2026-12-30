import { Effect } from "effect";
import { logCodedWarning } from "relkit/contracts/operation";
import { httpBoundary, HttpBoundaryError, observeHttp } from "./http-effect.js";
import type { RouteMaterializationOptions } from "./materialize-routes.js";
import { channelContext, type SubscribeInput } from "./realtime-rpc-support.js";
import { assertExpectedIdentity } from "./rpc-identity.js";
import type { RpcContext } from "./rpc.js";

/** Reads presence without acquiring a connection lease.
 * @param input - Submitted operation input; validation and authorization occur before effects are admitted.
 * @param context - Trusted Hono or oRPC request context containing request state and authentication.
 * @param options - Application dependencies and configuration for this domain.
 * @returns An effect yielding the current authorized presence snapshot without acquiring a lease.
 */
export const presence = Effect.fn("RealtimeSubscriptions.presence")(function* (
  input: SubscribeInput,
  context: RpcContext,
  options: RouteMaterializationOptions,
) {
  yield* httpBoundary("realtime.identity", () =>
    assertExpectedIdentity(context, options.clientIdentity!),
  );
  const resolved = yield* httpBoundary("realtime.authorize", () =>
    channelContext(input, context, options),
  );
  if (resolved.descriptor.presence === undefined)
    return yield* Effect.fail(
      new HttpBoundaryError({
        operation: "realtime.presence.read",
        cause: new Error("Presence is not enabled."),
      }),
    );
  const maxMembers =
    typeof resolved.descriptor.presence === "object"
      ? resolved.descriptor.presence.maxMembers
      : 1_000;
  return yield* httpBoundary("realtime.presence.read", () =>
    resolved.provider.readPresence({ ...resolved.scope, maxMembers }),
  );
});

/** The part of the realtime provider that ends a lease. */
type PresenceProvider = Awaited<ReturnType<typeof channelContext>>["provider"];

/**
 * Ends a member's presence when its subscription closes.
 * @param provider - The realtime provider.
 * @param lease - The lease it gave.
 * @returns An effect that never fails: a lease that stays expires by itself.
 */
export function releasePresence(
  provider: PresenceProvider,
  lease: Parameters<PresenceProvider["releasePresence"]>[0],
): Effect.Effect<void> {
  return observeHttp(
    "realtime.presence.release",
    httpBoundary("realtime.presence.release", () => provider.releasePresence(lease)),
  ).pipe(
    Effect.asVoid,
    Effect.catch((error) =>
      logCodedWarning(
        "RELKIT_REALTIME_PRESENCE_RELEASE_FAILED",
        "Presence release failed; the bounded lease will expire",
        error,
      ),
    ),
  );
}
