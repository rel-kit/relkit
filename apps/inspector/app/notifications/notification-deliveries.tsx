"use client";

import { useCallback, useState } from "react";
import { DetailList, type DetailItem } from "../../components/blocks/details";
import { StatusBadge } from "../../components/neon/status-badge";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { createInspectorClient } from "../../lib/client";
import { formatTimestamp } from "../../lib/format";
import { notificationDeliveries } from "../../lib/notification-actions";
import {
  deliveryDevice,
  deliveryKind,
  deliveryReceiver,
  deliverySubject,
  deliveryTone,
  hasEnded,
} from "../../lib/notification-delivery-model";
import type { InspectorNotificationDelivery } from "../../lib/notification.types";
import { useLiveRead } from "../../lib/use-live-read";
import { ActivityNote, ActivityRow, ReadStatus } from "./activity-row";

/** How many calls are read first, and the most the bridge gives. */
const FIRST_LIMIT = 50;
const MOST = 200;

/**
 * The Deliveries tab: the newest calls to the push providers, each with its kind, state and reason.
 * Without a notification it lists every call, those that keep a provider's groups in step among
 * them.
 */
export function NotificationDeliveries({
  notificationId,
  refresh,
}: {
  readonly notificationId?: string;
  readonly refresh: number;
}) {
  const [limit, setLimit] = useState(FIRST_LIMIT);
  const read = useCallback(
    () =>
      notificationDeliveries(createInspectorClient(), {
        limit,
        ...(notificationId === undefined ? {} : { notificationId }),
      }),
    [limit, notificationId],
  );
  const state = useLiveRead(read, refresh);
  const { value } = state;

  return (
    <div className="grid min-w-0 gap-3">
      <ReadStatus noun="deliveries" read={state} />
      {value?.available === false ? <ActivityNote>{value.reason}</ActivityNote> : null}
      {value?.available === true && value.deliveries.length === 0 ? (
        <ActivityNote>
          {notificationId === undefined
            ? "No push yet. Each push, and each call about a group or a user, appears here."
            : "No recent push of this notification. The next one appears here."}
        </ActivityNote>
      ) : null}
      {value === undefined || value.deliveries.length === 0 ? null : (
        <ol className="m-0 grid min-w-0 list-none gap-2 p-0" aria-label="Deliveries">
          {value.deliveries.map((delivery) => (
            <DeliveryRow key={delivery.id} delivery={delivery} />
          ))}
        </ol>
      )}
      {limit === FIRST_LIMIT && value?.deliveries.length === FIRST_LIMIT ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onPress={() => setLimit(MOST)}>
            Show up to {MOST}
          </Button>
          <span className="text-xs text-muted-foreground">The newest {FIRST_LIMIT} are shown.</span>
        </div>
      ) : null}
    </div>
  );
}

function DeliveryRow({ delivery }: { readonly delivery: InspectorNotificationDelivery }) {
  return (
    <ActivityRow
      title={deliverySubject(delivery)}
      badges={
        <>
          <Badge>{deliveryKind(delivery)}</Badge>
          <StatusBadge tone={deliveryTone(delivery)} label={delivery.state} />
        </>
      }
      receiver={deliveryReceiver(delivery)}
      time={delivery.createdAt}
      note={delivery.lastError}
    >
      <DetailList columns={2} items={deliveryItems(delivery)} />
      {hasEnded(delivery) && delivery.userId === null ? (
        <p className="m-0 text-xs text-muted-foreground">
          A call that has ended no longer keeps who it was for.
        </p>
      ) : null}
    </ActivityRow>
  );
}

/** The facts of a call. One the row does not have is left out, since it may have been forgotten. */
function deliveryItems(delivery: InspectorNotificationDelivery): readonly DetailItem[] {
  const { id, itemId, attempts, entry, to, nextAt, finishedAt } = delivery;
  const device = deliveryDevice(delivery, formatTimestamp);
  const audience = to !== null && "provider" in to ? JSON.stringify(to.provider) : undefined;
  return [
    { label: "Delivery ID", value: id, mono: true, copy: id },
    ...(itemId === null
      ? []
      : [{ label: "Notification ID", value: itemId, mono: true, copy: itemId }]),
    { label: "Entry", value: entry ?? "None; kept in the local outbox", mono: entry !== null },
    { label: "Attempts", value: String(attempts), mono: true },
    ...(device === undefined ? [] : [{ label: "Device", value: device }]),
    ...(audience === undefined ? [] : [{ label: "Audience", value: audience, mono: true }]),
    ...(nextAt === null ? [] : [{ label: "Due", value: formatTimestamp(nextAt), mono: true }]),
    ...(finishedAt === null
      ? []
      : [{ label: "Ended", value: formatTimestamp(finishedAt), mono: true }]),
  ];
}
