/** The push provider over FCM's HTTP v1 API. */
import type {
  PushContext,
  PushMember,
  PushProvider,
  PushResult,
  PushTarget,
} from "relkit/notifications/provider";
import type { FcmAudience, FcmFields } from "../message.types.js";
import { accessTokens } from "./access-token.js";
import { callGoogle, type GoogleClient, type GoogleRequest } from "./http.js";
import { outcomeOf, refusesToken, type FcmOperation } from "./outcome.js";
import { PRIVATE_KEY_RULE, readPrivateKey } from "./private-key.js";
import { fcmMessage, type FcmReceiver } from "./request.js";

/**
 * Settings of the FCM provider.
 * @example
 * const options = (privateKey: string): FcmProviderOptions => ({
 *   projectId: "shop",
 *   clientEmail: "push@shop.iam.gserviceaccount.com",
 *   privateKey,
 * });
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmProviderOptions {
  readonly projectId: string;
  readonly clientEmail: string;
  /** The service account's private key; line ends written as `\n` work. */
  readonly privateKey: string;
  /** Milliseconds each call to Google may take; 30000 when left out. */
  readonly timeout?: number;
  readonly validateOnly?: boolean;
  /** Written before a group's name; `relkit_` when left out. */
  readonly groupPrefix?: string;
  /** The `fetch` a test replaces. */
  readonly fetch?: typeof globalThis.fetch;
  /** The time in milliseconds, for a test with a clock of its own. */
  readonly now?: () => number;
}

/**
 * Creates the FCM provider. It calls Google only once a push leaves.
 * @param options - The service account, how groups are named, and what a test replaces.
 * @returns The provider.
 * @throws TypeError when the private key cannot be read; the message does not repeat it.
 * @example
 * const provider = await createFcmProvider({ projectId, clientEmail, privateKey });
 * @experimental Notifications are Labs and can change in any release.
 */
export async function createFcmProvider(
  options: FcmProviderOptions,
): Promise<PushProvider<FcmFields, FcmAudience>> {
  const key = await readPrivateKey(options.privateKey);
  if (key === undefined) throw new TypeError(`FCM privateKey ${PRIVATE_KEY_RULE}`);
  return fcmProvider(options, key);
}

/** Creates the provider with a key that was read. */
export function fcmProvider(
  options: Omit<FcmProviderOptions, "privateKey">,
  key: CryptoKey,
): PushProvider<FcmFields, FcmAudience> {
  const { projectId, clientEmail, validateOnly = false, groupPrefix = "relkit_" } = options;
  const project = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}`;
  const client: GoogleClient = {
    fetch: options.fetch ?? globalThis.fetch,
    now: options.now ?? Date.now,
    timeout: options.timeout ?? 30_000,
  };
  const tokens = accessTokens(client, { clientEmail, key });

  const call = async (
    operation: FcmOperation,
    { headers, ...request }: GoogleRequest,
    signal: AbortSignal,
    renewed = false,
  ): Promise<PushResult> => {
    const access = await tokens.get(signal);
    if ("failed" in access) return access.failed;

    const authorized = { ...headers, authorization: `Bearer ${access.token}` };
    const answer = await callGoogle(client, { ...request, headers: authorized }, signal);
    if (answer !== undefined && !renewed && refusesToken(answer)) {
      tokens.drop(access.token);
      return call(operation, { ...request, headers }, signal, true);
    }
    return outcomeOf(answer, operation, client.now());
  };

  return {
    send: async (message, target, { signal }: PushContext) => {
      signal.throwIfAborted();
      const receiver = receiverOf(target, groupPrefix);
      if (receiver === undefined) return NO_RECEIVER;
      const body = JSON.stringify({
        ...(validateOnly ? { validate_only: true } : {}),
        message: await fcmMessage(message, receiver, client.now()),
      });
      return call("send", { url: `${project}/messages:send`, ...JSON_POST, body }, signal);
    },
    // https://firebase.google.com/docs/cloud-messaging/manage-topic-subscriptions
    sync: async (change, { signal }) => {
      if (change.kind === "forget" || change.member.kind === "user") return NO_RECEIVER;
      const address = addressOf(change.member);
      const name = groupPrefix + change.group;
      if (isDots(address) || isDots(name)) return NO_PATH;
      const registration = encodeURIComponent(address);
      const subscriptions = `${project}/registrations/${registration}/topicSubscriptions`;
      const topic = encodeURIComponent(name);
      const request: GoogleRequest =
        change.kind === "join"
          ? { url: `${subscriptions}?topicName=${topic}`, ...JSON_POST, body: "{}" }
          : { url: `${subscriptions}/${topic}?allowMissing=true`, method: "DELETE", headers: {} };
      return call(change.kind, request, signal);
    },
  };
}

const JSON_POST = {
  method: "POST",
  headers: { "content-type": "application/json" },
} as const satisfies Partial<GoogleRequest>;

const NO_RECEIVER: PushResult = {
  status: "refused",
  scope: "message",
  reason: "FCM takes a device, a group, or an audience with either a topic or a condition",
};
const NO_PATH: PushResult = {
  status: "refused",
  scope: "message",
  reason: "The FCM API cannot address a topic or a device whose name is . or ..",
};

/** `fetch` resolves such a part of a path, encoded or not, so the call would reach another resource. */
function isDots(part: string): boolean {
  return part === "." || part === "..";
}

function receiverOf(target: PushTarget<FcmAudience>, groupPrefix: string): FcmReceiver | undefined {
  if (target.kind === "user") return undefined;
  if (target.kind === "device")
    return target.address.kind === "token"
      ? { token: target.address.token }
      : { fid: target.address.fid };
  const { audience } = target;
  if ("group" in audience) return { topic: groupPrefix + audience.group };
  const { topic, condition } = audience.provider;
  if (topic === undefined) return condition === undefined ? undefined : { condition };
  return condition === undefined ? { topic } : undefined;
}

function addressOf({ address }: Extract<PushMember, { readonly kind: "device" }>): string {
  return address.kind === "token" ? address.token : address.fid;
}
