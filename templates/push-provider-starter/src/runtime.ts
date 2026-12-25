/**
 * Runtime entry: the push adapter itself and the registration RelKit's server uses to create it for
 * each entry that selects `starterPush()`. RelKit validates the input, writes the text, keeps the
 * devices, and tries again; the adapter turns one finished message into one call, and the answer
 * into an outcome.
 */
import type {
  PushContext,
  PushMember,
  PushMessage,
  PushProvider,
  PushResult,
  PushTarget,
} from "relkit/notifications/provider";
import type { RuntimeProviderContext, RuntimeProviderIntegration } from "relkit/provider";
import type { StarterPushAudience, StarterPushFields } from "./index.js";
import {
  memoryService,
  type StarterAnswer,
  type StarterCall,
  type StarterService,
} from "./service.js";

/** Settings of one adapter. */
export interface StarterPushProviderOptions {
  /** The service that takes the calls; one in memory by default. */
  readonly service?: StarterService;
  /** Written before a group's name; `relkit_` when left out. */
  readonly groupPrefix?: string;
}

/**
 * Creates the adapter.
 * @param options - The service and how groups are named.
 * @returns An adapter that passes `@relkit/testing/push-conformance`.
 */
export function createStarterPushProvider(
  options: StarterPushProviderOptions = {},
): PushProvider<StarterPushFields, StarterPushAudience> {
  const { service = memoryService(), groupPrefix = "relkit_" } = options;

  const call = async (request: StarterCall, { signal }: PushContext): Promise<PushResult> => {
    signal.throwIfAborted();
    try {
      return outcomeOf(await service(request, signal));
    } catch {
      signal.throwIfAborted();
      // The error of a failed request can hold the request, so nothing of it is passed on.
      return { status: "retry", reason: "The provider gave no answer" };
    }
  };

  return {
    send: async (message, target, context) => {
      const receiver = receiverOf(target, groupPrefix);
      const body = requestOf(message, receiver, context.idempotencyKey);
      return call({ method: "POST", path: "/messages", body }, context);
    },
    // #region sync
    // Needed for `groups: true`. RelKit can make one change twice, so both calls can be repeated.
    sync: async (change, context) => {
      if (change.kind === "forget") return refused("message", "The provider keeps no users");
      const names = [groupPrefix + change.group, tokenOf(change.member)];
      // `fetch` resolves such a part of a path, so the call would reach another resource.
      if (names.some((name) => name === "." || name === ".."))
        return refused("message", "The provider cannot address the name . or ..");
      const [topic, token] = names.map(encodeURIComponent);
      const method = change.kind === "join" ? "PUT" : "DELETE";
      return call({ method, path: `/topics/${topic}/tokens/${token}` }, context);
    },
    // #endregion sync
  };
}

/** RelKit's message in the provider's fields, the notification's own fields over it, and the
 * receiver over everything. */
// #region request
function requestOf(
  message: PushMessage<StarterPushFields>,
  receiver: { readonly to: string } | { readonly topic: string },
  idempotencyKey: string,
): Readonly<Record<string, unknown>> {
  const { title, body, url, imageUrl, data, urgency, collapseKey, ttlSeconds } = message;
  return {
    title,
    ...(body === undefined ? {} : { body }),
    ...(url === undefined ? {} : { url }),
    ...(imageUrl === undefined ? {} : { image: imageUrl }),
    data,
    priority: urgency === "passive" ? "normal" : "high",
    ...(collapseKey === undefined ? {} : { collapse_key: collapseKey }),
    ttl: ttlSeconds,
    ...message.provider,
    idempotency_key: idempotencyKey,
    ...receiver,
  };
}
// #endregion request

/**
 * What an answer means for RelKit. Its reason names the status and never the provider's text, which
 * may repeat the token or the message.
 */
// #region outcome
function outcomeOf({ status, id, retryAfterMs }: StarterAnswer): PushResult {
  const reason = `The provider answered ${status}`;
  if (status >= 200 && status < 300)
    return id === undefined ? { status: "accepted" } : { status: "accepted", id };
  // The address no longer exists, and RelKit removes the device. Never for a wrong key or project.
  if (status === 410) return { status: "gone", reason };
  if (status === 408 || status === 429 || status >= 500)
    return { status: "retry", reason, ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
  // "connection" rests every push of the entry: only for what no message, device or user can cause.
  return refused(status === 401 ? "connection" : "message", reason);
}
// #endregion outcome

function refused(scope: "message" | "connection", reason: string): PushResult {
  return { status: "refused", scope, reason };
}

function receiverOf(target: PushTarget<StarterPushAudience>, groupPrefix: string) {
  if (target.kind !== "audience") return { to: tokenOf(target) };
  const { audience } = target;
  return { topic: "group" in audience ? groupPrefix + audience.group : audience.provider.topic };
}

/** RelKit gives an adapter only the kinds of address it declares. */
function tokenOf(member: PushMember): string {
  if (member.kind === "device" && member.address.kind === "token") return member.address.token;
  throw new TypeError("The starter reaches devices by their token");
}

/** Registers the adapter for the adapter id `starterPush()` names. */
export const runtimeIntegration = Object.freeze({
  kind: "runtime-integration",
  integrationId: "push-starter",
  registrations: Object.freeze([
    {
      capability: "push",
      adapterId: "starter-memory-push",
      protocolVersion: 1,
      create: ({ connection: { groupPrefix } }: RuntimeProviderContext) => ({
        value: createStarterPushProvider(typeof groupPrefix === "string" ? { groupPrefix } : {}),
      }),
    },
  ]),
}) satisfies RuntimeProviderIntegration<"push-starter">;
