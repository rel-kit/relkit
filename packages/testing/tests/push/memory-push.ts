/**
 * A push provider in memory and a correct adapter over it, for either kind of target. It answers
 * what the suite asks it to and records every call that reached it.
 */
import type {
  DeviceAddress,
  PushBehavior,
  PushChange,
  PushContext,
  PushMember,
  PushProvider,
  PushResult,
  PushTarget,
} from "relkit/notifications/provider";
import type {
  PushConformanceOptions,
  PushProviderAnswer,
  ReceivedPush,
  ReceivedPushCall,
} from "../../src/push-conformance.js";

/** The key the adapters are created with. */
export const KEY = "memory-push-key";
export const NOW = Date.parse("2026-12-25T09:00:00.000Z");
const PREFIX = "relkit_";

/** An adapter whose provider holds the devices, with every ability. */
export const USERS: PushBehavior = {
  targets: "user",
  audiences: { maxBytes: 3_000 },
  groups: true,
  languages: true,
  cancel: true,
  forget: true,
  identity: true,
};
/** An adapter for devices, with every ability but one text per language. */
export const DEVICES: PushBehavior = {
  targets: "device",
  addresses: ["token", "fid"],
  audiences: { maxBytes: 1_500 },
  groups: true,
  cancel: true,
  forget: true,
  identity: true,
};
/** The smallest adapter there is. */
export const SEND_ALONE: PushBehavior = { targets: "device", addresses: ["token"] };

export type MemoryAdapter = Required<PushProvider<unknown, unknown>>;

/** Changes one thing about the correct adapter. */
export type Fault = (adapter: MemoryAdapter) => PushProvider<unknown, unknown>;

/**
 * The options of the suite for the adapter in memory.
 * @param behavior - What it declares; it implements what that needs.
 * @param fault - What is wrong with it; nothing when left out.
 */
export function memoryPush(
  behavior: PushBehavior,
  fault: Fault = (adapter) => adapter,
): PushConformanceOptions {
  const calls: ReceivedPushCall[] = [];
  let answer: PushProviderAnswer = { kind: "accepted" };

  const ask = async (call: ReceivedPushCall, { signal }: PushContext): Promise<PushResult> => {
    signal.throwIfAborted();
    calls.push(call);
    return resultOf(answer, call, signal);
  };
  const adapter = (): MemoryAdapter => ({
    send: (message, target, context) => {
      const { title, body, url, imageUrl, data, collapseKey, ttlSeconds, locale } = message;
      const own = body === undefined ? { title } : { title, body };
      const localized = {
        ...message.localized,
        ...(locale === undefined ? {} : { [locale]: own }),
      };
      const call: ReceivedPush = {
        kind: "send",
        to: receiverOf(target),
        id: `msg_${calls.length + 1}`,
        title,
        data,
        ttlSeconds,
        idempotencyKey: context.idempotencyKey,
        ...(body === undefined ? {} : { body }),
        ...(url === undefined ? {} : { url }),
        ...(imageUrl === undefined ? {} : { imageUrl }),
        ...(collapseKey === undefined ? {} : { collapseKey }),
        ...(Object.keys(localized).length === 0 ? {} : { localized }),
      };
      return ask(call, context);
    },
    sync: (change, context) =>
      ask(
        change.kind === "forget"
          ? change
          : {
              kind: change.kind,
              group: PREFIX + change.group,
              member: receiverOf(change.member),
            },
        context,
      ),
    cancel: (id, context) => ask({ kind: "cancel", id }, context),
    identify: async (userId) => ({
      token: `proof-of-${userId}`,
      expiresAt: new Date(NOW + 600_000),
    }),
  });

  return {
    create: () => declaredOnly(fault(adapter()), behavior),
    behavior,
    answer: (next) => {
      answer = next;
    },
    received: () => calls,
    secrets: [KEY],
    now: () => NOW,
    ...(behavior.audiences === undefined
      ? {}
      : { audience: { value: { topic: "news" }, to: "news" } }),
  };
}

/** Runs what `send` does and changes its result. */
export function withResult(
  adapter: MemoryAdapter,
  change: (result: PushResult, to: PushTarget<unknown>) => PushResult,
): MemoryAdapter {
  return {
    ...adapter,
    send: async (message, target, context) =>
      change(await adapter.send(message, target, context), target),
  };
}

type SendArguments = Parameters<MemoryAdapter["send"]>;

/** Changes what one call of `send` is given. */
export const sending =
  (change: (...given: SendArguments) => Partial<SendArguments[0] & SendArguments[2]>): Fault =>
  (adapter) => ({
    ...adapter,
    send: (message, target, context) => {
      const changed = change(message, target, context);
      return adapter.send({ ...message, ...changed }, target, { ...context, ...changed });
    },
  });

/** Changes who a call of `send` reaches. */
export const aiming =
  (change: (target: PushTarget<unknown>) => PushTarget<unknown>): Fault =>
  (adapter) => ({
    ...adapter,
    send: (message, target, context) => adapter.send(message, change(target), context),
  });

/** Changes what a call of `sync` is given. */
export const syncing =
  (change: (change: PushChange) => PushChange): Fault =>
  (adapter) => ({
    ...adapter,
    sync: (given, context) => adapter.sync(change(given), context),
  });

/** The address or the ID of a member. */
export function idOf(member: PushMember): string {
  return member.kind === "user" ? member.userId : addressOf(member.address);
}

function addressOf(address: DeviceAddress): string {
  return address.kind === "token" ? address.token : address.fid;
}

function receiverOf(target: PushTarget<unknown>): string {
  if (target.kind !== "audience") return idOf(target);
  const { audience } = target;
  if ("group" in audience) return PREFIX + audience.group;
  return (audience.provider as { readonly topic: string }).topic;
}

/** Waits as a request does that gets no answer. */
function untilAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

/** Leaves out the operations that the behavior does not need. */
function declaredOnly(
  adapter: PushProvider<unknown, unknown>,
  behavior: PushBehavior,
): PushProvider<unknown, unknown> {
  const { send, sync, cancel, identify } = adapter;
  const syncs = behavior.groups === true || behavior.forget === true;
  return {
    send,
    ...(syncs && sync !== undefined ? { sync } : {}),
    ...(behavior.cancel === true && cancel !== undefined ? { cancel } : {}),
    ...(behavior.identity === true && identify !== undefined ? { identify } : {}),
  };
}

function resultOf(
  answer: PushProviderAnswer,
  call: ReceivedPushCall,
  signal: AbortSignal,
): PushResult | Promise<PushResult> {
  switch (answer.kind) {
    case "accepted":
      return call.kind === "send" && call.id !== undefined
        ? { status: "accepted", id: call.id }
        : { status: "accepted" };
    case "gone":
      return { status: "gone", reason: "NOT_REGISTERED" };
    case "busy":
      return { status: "retry", reason: "HTTP 429", retryAfterMs: answer.retryAfterMs };
    case "messageRefused":
      return { status: "refused", scope: "message", reason: "BAD_MESSAGE" };
    case "connectionRefused":
      return { status: "refused", scope: "connection", reason: "BAD_KEY" };
    case "silent":
      return untilAborted(signal);
    case "unreachable":
      throw new TypeError("fetch failed");
  }
}
