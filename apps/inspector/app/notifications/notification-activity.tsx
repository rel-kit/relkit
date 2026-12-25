"use client";

import { Section } from "../../components/blocks/section";
import { ContentTabs } from "../../components/ui/tabs";
import { NotificationDeliveries } from "./notification-deliveries";
import { PushOutbox } from "./push-outbox";

/**
 * The latest calls to the push providers and the local push outbox, each in its own tab and read
 * again while it is open.
 */
export function NotificationActivity({
  notificationId,
  refresh = 0,
}: {
  /** One notification; every call without it, those about groups and users among them. */
  readonly notificationId?: string;
  /** A count that reads both again when it changes. */
  readonly refresh?: number;
}) {
  return (
    <Section
      id="notification-activity"
      title="Activity"
      description="Newest first, read again every 5 seconds."
    >
      <ContentTabs
        label="Notification activity"
        items={[
          {
            id: "deliveries",
            label: "Deliveries",
            content: (
              <NotificationDeliveries
                refresh={refresh}
                {...(notificationId === undefined ? {} : { notificationId })}
              />
            ),
          },
          { id: "outbox", label: "Outbox", content: <PushOutbox refresh={refresh} /> },
        ]}
      />
    </Section>
  );
}
