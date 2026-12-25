/** The push provider over OneSignal's REST API. */
import type { PushContext, PushProvider, PushResult } from "relkit/notifications/provider";
import type { OneSignalAudience, OneSignalFields } from "../message.types.js";
import { groupTag } from "./group-tag.js";
import { API, callOneSignal, JSON_HEADERS, pause, type OneSignalClient } from "./http.js";
import { IDENTITY_KEY_RULE, readIdentityKey, signIdentity } from "./identity-key.js";
import { outcomeOf } from "./outcome.js";
import { oneSignalRequest, receiverOf } from "./request.js";
import { userChanges } from "./user-changes.js";

/**
 * Settings of the OneSignal provider.
 * @example
 * const options = (apiKey: string): OneSignalProviderOptions => ({
 *   appId: "3b5a1c1e-6f0d-4c55-9d0e-2f6a4f0f7f11",
 *   apiKey,
 * });
 * @experimental Notifications are Labs and can change in any release.
 */
export interface OneSignalProviderOptions {
  readonly appId: string;
  readonly apiKey: string;
  /** The private key of the identity verification; without it nothing is signed. */
  readonly identityKey?: string;
  /** Milliseconds each call to OneSignal may take; 30000 when left out. */
  readonly timeout?: number;
  /** Written before a group's name; `relkit_` when left out. */
  readonly groupPrefix?: string;
  /** The `fetch` a test replaces. */
  readonly fetch?: typeof globalThis.fetch;
  /** The time in milliseconds, for a test with a clock of its own. */
  readonly now?: () => number;
  /** Waits between two calls about one user, for a test with a clock of its own. */
  readonly pause?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}

/**
 * Creates the OneSignal provider. It calls OneSignal only once a push or a change leaves.
 * @param options - The app and its keys, how groups are named, and what a test replaces.
 * @returns The provider.
 * @throws TypeError when the identity key cannot be read; the message does not repeat it.
 * @example
 * const provider = await createOneSignalProvider({ appId, apiKey, identityKey });
 * @experimental Notifications are Labs and can change in any release.
 */
export async function createOneSignalProvider(
  options: OneSignalProviderOptions,
): Promise<PushProvider<OneSignalFields, OneSignalAudience>> {
  if (options.identityKey === undefined) return oneSignalProvider(options, undefined);
  const key = await readIdentityKey(options.identityKey);
  if (key === undefined) throw new TypeError(`OneSignal identityKey ${IDENTITY_KEY_RULE}`);
  return oneSignalProvider(options, key);
}

/** Creates the provider with an identity key that was read. */
export function oneSignalProvider(
  options: Omit<OneSignalProviderOptions, "identityKey">,
  identityKey: CryptoKey | undefined,
): PushProvider<OneSignalFields, OneSignalAudience> {
  const { appId, apiKey, groupPrefix = "relkit_" } = options;
  const client: OneSignalClient = {
    fetch: options.fetch ?? globalThis.fetch,
    now: options.now ?? Date.now,
    timeout: options.timeout ?? 30_000,
  };
  const users = userChanges(client, { appId, apiKey, identityKey, pause: options.pause ?? pause });
  const appHeaders = { ...JSON_HEADERS, authorization: `Key ${apiKey}` };

  return {
    // https://documentation.onesignal.com/reference/push-notification
    send: async (message, target, { signal, idempotencyKey }: PushContext) => {
      signal.throwIfAborted();
      const receiver = await receiverOf(target, groupPrefix);
      if (receiver === undefined) return NO_RECEIVER;
      const body = await oneSignalRequest(message, { appId, idempotencyKey, receiver });
      const request = {
        url: `${API}/notifications`,
        method: "POST",
        headers: appHeaders,
        body: JSON.stringify(body),
      } as const;
      const answer = await callOneSignal(client, request, signal);
      return outcomeOf(answer, "send", client.now(), Object.keys(body));
    },
    sync: async (change, { signal }) => {
      signal.throwIfAborted();
      if (change.kind === "forget") return users.forget(change.userId, signal);
      if (change.member.kind === "device") return NO_RECEIVER;
      const { userId } = change.member;
      const tag = await groupTag(groupPrefix, change.group);
      return change.kind === "join"
        ? users.join({ userId, tag }, signal)
        : users.leave({ userId, tag }, signal);
    },
    // https://documentation.onesignal.com/reference/cancel-message
    cancel: async (id, { signal }) => {
      const url = `${API}/notifications/${encodeURIComponent(id)}?app_id=${encodeURIComponent(appId)}`;
      const request = { url, method: "DELETE", headers: appHeaders } as const;
      return outcomeOf(await callOneSignal(client, request, signal), "cancel", client.now());
    },
    identify: async (userId) => {
      if (identityKey === undefined)
        throw new TypeError("OneSignal has no identityKey to sign with");
      return signIdentity(identityKey, { appId, userId, now: client.now() });
    },
  };
}

const NO_RECEIVER: PushResult = {
  status: "refused",
  scope: "message",
  reason: "OneSignal takes a user, a group or an audience with one way of targeting",
};
