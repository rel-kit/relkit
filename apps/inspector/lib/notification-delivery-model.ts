/**
 * What a row of the Deliveries tab says of one call to a push provider. A call that has ended
 * forgets its receiver, so a group or an audience that is null is no fault and is not shown as one.
 */
import type { StatusTone } from "../components/neon/status-badge";
import type { InspectorNotificationDelivery } from "./notification.types";

const TONES: Readonly<Record<InspectorNotificationDelivery["state"], StatusTone>> = {
  pending: "live",
  sending: "live",
  sent: "success",
  skipped: "neutral",
  expired: "warning",
  failed: "danger",
  cancelled: "neutral",
};

/** The colour of a call's state. */
export function deliveryTone({ state }: InspectorNotificationDelivery): StatusTone {
  return TONES[state];
}

/** Whether the call was made or given up, so that its row holds no receiver any more. */
export function hasEnded({ state }: Pick<InspectorNotificationDelivery, "state">): boolean {
  return state !== "pending" && state !== "sending";
}

/** The kind of a call: that of the contract, with a push to one user told from one to many. Once it
 * ended nothing says any more whether many were a group. */
export function deliveryKind({ kind, userId, to }: InspectorNotificationDelivery): string {
  if (kind !== "push") return kind;
  if (userId !== null) return "push";
  if (to === null) return "broadcast or group";
  return "group" in to ? "group push" : "broadcast";
}

const SUBJECTS: Readonly<
  Record<InspectorNotificationDelivery["kind"], (delivery: InspectorNotificationDelivery) => string>
> = {
  push: ({ notification }) => notification ?? "A notification that was removed",
  join: ({ group }) => `Join ${group ?? "a group"}`,
  leave: ({ group }) => `Leave ${group ?? "a group"}`,
  forget: () => "Forget the user",
  cancel: () => "Stop a push",
};

/** What the call is about: the notification of a push, or what it asks of the provider. */
export function deliverySubject(delivery: InspectorNotificationDelivery): string {
  return SUBJECTS[delivery.kind](delivery);
}

/** Who a push or another call is for; undefined once the row has forgotten it. */
export function deliveryReceiver({
  userId,
  to,
}: Pick<InspectorNotificationDelivery, "userId" | "to">): string | undefined {
  if (userId !== null) return userId;
  if (to === null) return undefined;
  return "group" in to ? `group ${to.group}` : "provider audience";
}

/** The device of a call, such as `web, last seen 2026-…`; undefined without one. */
export function deliveryDevice(
  { device }: Pick<InspectorNotificationDelivery, "device">,
  time: (iso: string) => string,
): string | undefined {
  if (device === null) return undefined;
  const seen =
    device.lastSeenAt === null ? "removed since" : `last seen ${time(device.lastSeenAt)}`;
  return `${device.platform} through ${device.adapter}, ${seen}`;
}
