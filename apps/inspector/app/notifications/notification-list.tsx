"use client";

import { DetailList } from "../../components/blocks/details";
import { Badge } from "../../components/ui/badge";
import type { InspectorObject, InspectorPage, InspectorQuery } from "../../lib/api-types";
import { createInspectorClient } from "../../lib/client";
import { notificationFields, preferenceText } from "../../lib/notification-model";
import type { NotificationFields } from "../../lib/notification-model";
import { ResourceTable, type ResourceTableItem } from "../resource-table";
import { NotificationActivity } from "./notification-activity";

type NotificationItem = ResourceTableItem & NotificationFields;

async function load(query: InspectorQuery): Promise<InspectorPage<NotificationItem>> {
  const page = await createInspectorClient().list<InspectorObject>("notifications", query);
  return { ...page, items: page.items.map((node) => ({ ...notificationFields(node) })) };
}

/**
 * The Notifications page: each notification of the graph with its channels and preference, then the
 * latest calls to the push providers and the local outbox of every notification.
 */
export function NotificationList() {
  return (
    <ResourceTable
      title="Notifications"
      description="Notifications the application declares, with their channels and who decides on them."
      noun="notifications"
      declare="Add one with `relkit add notification` and it appears here."
      load={load}
      columns={[
        {
          key: "domain",
          label: "Domain",
          render: (item) => <Badge>{item.domainId || "—"}</Badge>,
        },
        { key: "channels", label: "Channels", render: (item) => <Channels item={item} /> },
        {
          key: "preference",
          label: "Preference",
          render: (item) => <Mono>{item.broadcast ? "—" : item.preference}</Mono>,
        },
        { key: "urgency", label: "Urgency", render: (item) => <Mono>{item.urgency}</Mono> },
      ]}
      href={(item) => `/notifications/${encodeURIComponent(item.id)}`}
      openLabel="Open notification"
      details={(item) => (
        <DetailList
          columns={2}
          items={[
            { label: "ID", value: item.id, mono: true, copy: item.id },
            { label: "Domain", value: item.domainId, mono: true },
            { label: "Channels", value: item.channels.join(", "), mono: true },
            { label: "Broadcast", value: item.broadcast ? "Yes" : "No" },
            { label: "Preference", value: preferenceText(item) },
            { label: "Urgency", value: item.urgency, mono: true },
          ]}
        />
      )}
      footer={<NotificationActivity />}
    />
  );
}

function Channels({ item }: { readonly item: NotificationItem }) {
  return (
    <span className="flex items-center gap-1">
      {item.channels.map((channel) => (
        <Badge key={channel}>{channel}</Badge>
      ))}
      {item.broadcast ? <Badge>broadcast</Badge> : null}
    </span>
  );
}

function Mono({ children }: { readonly children: string }) {
  return <span className="font-mono text-xs text-muted-foreground">{children}</span>;
}
