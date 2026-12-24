/** The push adapter contract as an author outside RelKit writes against it. */
import {
  definePushBehavior,
  type DeviceAddress,
  type PushBehavior,
  type PushChange,
  type PushMember,
  type PushMessage,
  type PushProvider,
  type PushResult,
  type PushTarget,
} from "relkit/notifications/provider";

// The smallest adapter: one method and one kind of target.
const starter: PushProvider = {
  async send(message, target, { signal, entry, idempotencyKey }) {
    signal.throwIfAborted();
    if (target.kind !== "device") return { status: "refused", scope: "message", reason: "device" };
    const address: string = target.address.kind === "token" ? target.address.token : "";
    const seconds: number = message.ttlSeconds;
    void [seconds, entry];
    return { status: "accepted", id: `${idempotencyKey}:${address}` };
  },
};
// @ts-expect-error an adapter without its own options gets none
const noOptions: PushMessage = { ...({} as PushMessage), provider: { badge: 1 } };
void [starter, noOptions];

// An adapter with every optional method, its own options and its own audiences.
interface Fields {
  readonly badge?: number;
}
type Audience = { readonly segment: string };
const full: PushProvider<Fields, Audience> = {
  async send(message, target) {
    const badge: number | undefined = message.provider?.badge;
    const french: string | undefined = message.localized?.["fr"]?.title;
    if (target.kind === "audience")
      return {
        status: "accepted",
        id: "group" in target.audience ? target.audience.group : target.audience.provider.segment,
      };
    void [badge, french];
    return { status: "retry", reason: "busy", retryAfterMs: 1_000 };
  },
  async sync(change) {
    if (change.kind === "forget") return { status: "gone", reason: change.userId };
    const member: PushMember = change.member;
    void [change.group, member];
    return { status: "accepted" };
  },
  cancel: async () => ({ status: "accepted" }),
  identify: async (userId) => ({ token: userId, expiresAt: new Date() }),
};
void full;

// The three targets; an adapter without audiences of its own is still given groups.
const targets: PushTarget<Audience>[] = [
  { kind: "device", address: { kind: "fid", fid: "f" }, platform: "ios" },
  { kind: "user", userId: "user_1" },
  { kind: "audience", audience: { group: "staff" } },
  { kind: "audience", audience: { provider: { segment: "active" } } },
];
const group: PushTarget = { kind: "audience", audience: { group: "staff" } };
// @ts-expect-error this adapter names no audience of its own
const ownAudience: PushTarget = { kind: "audience", audience: { provider: { segment: "active" } } };
// @ts-expect-error a token address holds a token
const address: DeviceAddress = { kind: "token", fid: "f" };
// @ts-expect-error a platform RelKit does not know
const platform: PushMember = { kind: "device", address: { kind: "fid", fid: "f" }, platform: "tv" };
// @ts-expect-error only one user is forgotten, and not from a group
const forget: PushChange = { kind: "forget", group: "staff" };
// @ts-expect-error a refusal says whether the message or the connection is at fault
const refused: PushResult = { status: "refused", reason: "bad key" };
void [targets, group, ownAudience, address, platform, forget, refused];

// What an adapter declares keeps its literal types, for the registry to read.
const declared = definePushBehavior({
  targets: "device",
  addresses: ["token", "fid"],
  audiences: { maxBytes: 1500 },
  groups: true,
  ownedFields: ["token", "topic"],
}).value;
const device: "device" = declared.targets;
const maxBytes: 1500 = declared.audiences.maxBytes;
const kinds: readonly ["token", "fid"] = declared.addresses;
const held: PushBehavior = definePushBehavior({
  targets: "user",
  audiences: { maxBytes: 3000 },
  groups: true,
  languages: true,
  cancel: true,
  forget: true,
  identity: true,
}).value;
void [device, maxBytes, kinds, held];

// @ts-expect-error an adapter with device targets says which addresses it takes
definePushBehavior({ targets: "device" });
// @ts-expect-error the provider holds the devices, so no address is taken
definePushBehavior({ targets: "user", addresses: ["token"] });
// @ts-expect-error a target that does not exist
definePushBehavior({ targets: "topic" });
// @ts-expect-error what an adapter lacks is left out
definePushBehavior({ targets: "user", cancel: false });
// @ts-expect-error an audience has a size
definePushBehavior({ targets: "user", audiences: true });
