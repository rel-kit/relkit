/** One adapter for each case of the push suite, wrong in the one thing that case is about. */
import type { PushBehavior } from "relkit/notifications/provider";
import type { PushConformanceCaseId } from "../../src/push-conformance.js";
import {
  aiming,
  DEVICES,
  idOf,
  NOW,
  sending,
  syncing,
  USERS,
  withResult,
  type Fault,
} from "./memory-push.js";

interface Broken {
  readonly behavior: PushBehavior;
  readonly fault: Fault;
  /** What the failure says the adapter did. */
  readonly says: string;
}

const readable = (group: string) => group.replace(/[^a-zA-Z0-9]/gu, "_");

export const BROKEN: Readonly<Record<PushConformanceCaseId, Broken>> = {
  "declared-matches-implemented": {
    behavior: DEVICES,
    fault: ({ cancel: _missing, ...adapter }) => adapter,
    says: "declares cancel: true and has no operation cancel",
  },
  message: {
    behavior: DEVICES,
    fault: sending(({ body, collapseKey }) =>
      body === undefined || collapseKey === undefined ? {} : { collapseKey: "one-key" },
    ),
    says: "did not deliver collapseKey",
  },
  "title-alone": {
    behavior: DEVICES,
    fault: sending(({ body }) => ({ body: String(body) })),
    says: 'made up a body for a message that has none: "undefined"',
  },
  "device-token": {
    behavior: DEVICES,
    fault: aiming((target) =>
      target.kind === "device" && target.address.kind === "token"
        ? { ...target, address: { kind: "token", token: "another" } }
        : target,
    ),
    says: 'reached another receiver than its target: "another"',
  },
  "device-fid": {
    behavior: DEVICES,
    fault: aiming((target) =>
      target.kind === "device" && target.address.kind === "fid"
        ? { ...target, address: { kind: "fid", fid: "another" } }
        : target,
    ),
    says: 'reached another receiver than its target: "another"',
  },
  user: {
    behavior: USERS,
    fault: aiming((target) =>
      target.kind === "user" ? { kind: "user", userId: "another" } : target,
    ),
    says: 'reached another receiver than its target: "another"',
  },
  "message-id": {
    behavior: DEVICES,
    fault: (adapter) =>
      withResult(adapter, (result) =>
        result.status === "accepted" ? { status: "accepted", id: "always-this" } : result,
      ),
    says: "always-this",
  },
  gone: {
    behavior: DEVICES,
    fault: (adapter) =>
      withResult(adapter, (result) =>
        result.status === "gone" ? { status: "retry", reason: "NOT_REGISTERED" } : result,
      ),
    says: 'did not report a dead address as gone: {"status":"retry"',
  },
  busy: {
    behavior: DEVICES,
    fault: (adapter) =>
      withResult(adapter, (result) =>
        result.status === "retry" ? { ...result, retryAfterMs: 1_000 } : result,
      ),
    says: "left out how long the provider asked to wait",
  },
  "message-refused": {
    behavior: DEVICES,
    fault: (adapter) =>
      withResult(adapter, (result) =>
        result.status === "refused" ? { ...result, scope: "connection" } : result,
      ),
    says: "did not report a bad message as refused for the message",
  },
  "connection-refused": {
    behavior: DEVICES,
    fault: (adapter) =>
      withResult(adapter, (result) =>
        result.status === "refused" && result.scope === "connection"
          ? { status: "gone", reason: "404" }
          : result,
      ),
    says: 'did not report refused credentials as refused for the connection: {"status":"gone"',
  },
  unreachable: {
    behavior: DEVICES,
    fault: (adapter) => ({
      ...adapter,
      send: (message, target, context) =>
        adapter.send(message, target, context).catch((error: unknown) => {
          if (context.signal.aborted) throw error;
          return { status: "refused", scope: "message", reason: "no answer" } as const;
        }),
    }),
    says: 'took a call without an answer for a final one: "refused"',
  },
  abort: {
    behavior: DEVICES,
    fault: sending(() => ({ signal: new AbortController().signal })),
    says: "send went on after its signal was aborted",
  },
  "idempotency-key": {
    behavior: DEVICES,
    fault: sending(({ title }) => ({ idempotencyKey: title })),
    says: "the first attempt did not carry the idempotency key",
  },
  "private-values": {
    behavior: DEVICES,
    fault: (adapter) =>
      withResult(adapter, (result, to) =>
        result.status === "gone" && to.kind === "device"
          ? { ...result, reason: `No device ${idOf(to)}` }
          : result,
      ),
    says: 'send put the address of the device in a reason when the provider answered "gone"',
  },
  audience: {
    behavior: DEVICES,
    fault: aiming((target) =>
      target.kind === "audience" && "provider" in target.audience
        ? { kind: "audience", audience: { group: "news" } }
        : target,
    ),
    says: 'changed an audience of the provider\'s own: "relkit_news"',
  },
  "group-audience": {
    behavior: DEVICES,
    fault: aiming((target) =>
      target.kind === "audience" && "group" in target.audience
        ? { kind: "audience", audience: { provider: { topic: target.audience.group } } }
        : target,
    ),
    says: 'reached the group as "conformance-audience"',
  },
  languages: {
    behavior: USERS,
    fault: (adapter) => ({
      ...adapter,
      send: ({ localized: _dropped, ...message }, target, context) =>
        adapter.send(message, target, context),
    }),
    says: "lost the text in en",
  },
  join: {
    behavior: DEVICES,
    fault: syncing((change) =>
      change.kind === "join" ? { ...change, member: { kind: "user", userId: "?" } } : change,
    ),
    says: "sync of a join made another change",
  },
  leave: {
    behavior: DEVICES,
    fault: syncing((change) => (change.kind === "leave" ? { ...change, kind: "join" } : change)),
    says: "sync of a leave made another change",
  },
  "group-names": {
    behavior: DEVICES,
    fault: (adapter) => ({
      ...aiming((target) =>
        target.kind === "audience" && "group" in target.audience
          ? { kind: "audience", audience: { group: readable(target.audience.group) } }
          : target,
      )(adapter),
      sync: syncing((change) =>
        change.kind === "forget" ? change : { ...change, group: readable(change.group) },
      )(adapter).sync!,
    }),
    says: 'gave the groups "depot-cairo" and "depot.cairo" one name',
  },
  "repeated-change": {
    behavior: DEVICES,
    fault: (adapter) => {
      const made = new Set<string>();
      return {
        ...adapter,
        sync: async (change, context) => {
          const key = JSON.stringify(change);
          if (made.has(key)) return { status: "refused", scope: "message", reason: "409" };
          made.add(key);
          return adapter.sync(change, context);
        },
      };
    },
    says: "did not accept a join made a second time",
  },
  forget: {
    behavior: USERS,
    fault: (adapter) => ({
      ...adapter,
      sync: (change, context) =>
        change.kind === "forget" && !context.signal.aborted
          ? Promise.resolve({ status: "accepted" })
          : adapter.sync(change, context),
    }),
    says: "made no call that removes the user",
  },
  cancel: {
    behavior: USERS,
    fault: (adapter) => ({
      ...adapter,
      cancel: (_id, context) => adapter.cancel(context.idempotencyKey, context),
    }),
    says: "cancel did not stop the message it was given",
  },
  identify: {
    behavior: USERS,
    fault: (adapter) => ({
      ...adapter,
      identify: async (userId, context) => ({
        ...(await adapter.identify(userId, context)),
        expiresAt: new Date(NOW),
      }),
    }),
    says: "identify answered an expiresAt that is not a time to come",
  },
};
