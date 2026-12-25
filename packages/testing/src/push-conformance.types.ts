/** The shapes the push conformance suite takes from an adapter's test. */
import type { PushBehavior, PushProvider } from "relkit/notifications/provider";

/**
 * What the provider answers from now on, until the test's stub is told otherwise. The stub turns
 * each one into the answer its provider documents:
 *
 * - `accepted`: it takes the call, also a group change or a removal it already holds.
 * - `gone`: the address no longer exists, or nobody of that user can be reached.
 * - `busy`: it asks to come back after `retryAfterMs`.
 * - `messageRefused`: it refuses this call for what is in it.
 * - `connectionRefused`: it refuses the credentials.
 * - `silent`: it receives the call and gives no answer, and the request stays open until the adapter
 *   ends it.
 * - `unreachable`: there is no answer, for example because the connection dropped.
 *
 * An answer that refuses should repeat the request in its text, as many providers do, so that the
 * suite sees whether the adapter passes that text on.
 * @example const answer: PushProviderAnswer = { kind: "busy", retryAfterMs: 120_000 };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushProviderAnswer =
  | {
      readonly kind:
        "accepted" | "gone" | "messageRefused" | "connectionRefused" | "silent" | "unreachable";
    }
  | { readonly kind: "busy"; readonly retryAfterMs: number };

/**
 * A message as the provider received it, decoded by the adapter's test from its stub's request.
 * @example
 * const call: ReceivedPush = { kind: "send", to: "token-1", id: "m1", title: "Shipped", data: {} };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface ReceivedPush {
  readonly kind: "send";
  /** The receiver in the provider's words: the token, the installation ID, the user's ID, or the
   * name the provider has for a group. */
  readonly to: string;
  /** The ID the provider answered with, when it gives one. */
  readonly id?: string;
  readonly title: string;
  readonly body?: string;
  readonly url?: string;
  readonly imageUrl?: string;
  /** The values for the client, without fields the adapter adds. */
  readonly data: Readonly<Record<string, string>>;
  readonly collapseKey?: string;
  readonly ttlSeconds?: number;
  readonly idempotencyKey?: string;
  /** The text by locale, where the adapter declares `languages`. */
  readonly localized?: Readonly<Record<string, { readonly title: string; readonly body?: string }>>;
}

/**
 * One call as the provider received it. A request for an access token is not one.
 * @example const call: ReceivedPushCall = { kind: "join", group: "relkit_staff", member: "token-1" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type ReceivedPushCall =
  | ReceivedPush
  | {
      readonly kind: "join" | "leave";
      /** The name the provider has for the group. */
      readonly group: string;
      /** The token, the installation ID or the user's ID. */
      readonly member: string;
    }
  | { readonly kind: "forget"; readonly userId: string }
  | { readonly kind: "cancel"; readonly id: string };

/**
 * What a provider has no place or no answer for. The suite leaves out what depends on it.
 * @example const lacks: readonly PushProviderGap[] = ["idempotencyKey"];
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushProviderGap =
  "gone" | "retryAfter" | "idempotencyKey" | "url" | "imageUrl" | "data" | "collapseKey" | "ttl";

/**
 * What an adapter's test hands the suite.
 * @example
 * const options = (stub: Omit<PushConformanceOptions, "behavior">): PushConformanceOptions => ({
 *   ...stub,
 *   behavior: { targets: "device", addresses: ["token"] },
 * });
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushConformanceOptions {
  /** A fresh adapter for one case, over the test's stub. */
  readonly create: () => PushProvider<unknown, unknown> | Promise<PushProvider<unknown, unknown>>;
  /** What the adapter declares, as given to `definePushBehavior`. */
  readonly behavior: PushBehavior;
  /** Makes the stub answer this way from now on. */
  readonly answer: (answer: PushProviderAnswer) => void;
  /** Every call the provider received so far, oldest first, also the ones it refused. */
  readonly received: () => readonly ReceivedPushCall[] | Promise<readonly ReceivedPushCall[]>;
  /** The keys the adapter was created with. None is empty, and none may be in a
   * reason, an error or a log. */
  readonly secrets: readonly string[];
  /** An audience of the provider's own, and the `to` it arrives as. */
  readonly audience?: { readonly value: unknown; readonly to: string };
  /** What the provider has no place or no answer for. */
  readonly lacks?: readonly PushProviderGap[];
  /** The time the adapter reads, for a test with a clock of its own. */
  readonly now?: () => number;
}

/**
 * The cases of the push suite, in run order.
 * @example const id: PushConformanceCaseId = "abort";
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushConformanceCaseId =
  | "declared-matches-implemented"
  | "message"
  | "title-alone"
  | "device-token"
  | "device-fid"
  | "user"
  | "message-id"
  | "gone"
  | "busy"
  | "message-refused"
  | "connection-refused"
  | "unreachable"
  | "abort"
  | "idempotency-key"
  | "private-values"
  | "audience"
  | "group-audience"
  | "languages"
  | "join"
  | "leave"
  | "group-names"
  | "repeated-change"
  | "forget"
  | "cancel"
  | "identify";
