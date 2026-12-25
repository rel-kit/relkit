"use client";

import { useCallback } from "react";
import { CodeBlock } from "../../components/blocks/code-block";
import { DetailList, type DetailItem } from "../../components/blocks/details";
import { Badge } from "../../components/ui/badge";
import { createInspectorClient } from "../../lib/client";
import { pushOutbox } from "../../lib/notification-actions";
import type { InspectorOutboxPush } from "../../lib/notification.types";
import { useLiveRead } from "../../lib/use-live-read";
import { ActivityNote, ActivityRow, ReadStatus } from "./activity-row";

/**
 * The Outbox tab: the pushes `relkit dev` kept instead of sending them, newest first. An
 * application whose pushes go to their provider keeps none, and the tab says why.
 */
export function PushOutbox({ refresh }: { readonly refresh: number }) {
  const read = useCallback(() => pushOutbox(createInspectorClient()), []);
  const state = useLiveRead(read, refresh);
  const { value } = state;

  return (
    <div className="grid min-w-0 gap-3">
      <ReadStatus noun="outbox" read={state} />
      {value?.available === false ? <ActivityNote>{value.reason}</ActivityNote> : null}
      {value?.available === true && value.pushes.length === 0 ? (
        <ActivityNote>
          The outbox is empty. The pushes of every notification appear here under{" "}
          <code>relkit dev</code>, test sends among them.
        </ActivityNote>
      ) : null}
      {value === undefined || value.pushes.length === 0 ? null : (
        <ol className="m-0 grid min-w-0 list-none gap-2 p-0" aria-label="Outbox pushes">
          {[...value.pushes].reverse().map((push) => (
            <OutboxRow key={push.id} push={push} />
          ))}
        </ol>
      )}
    </div>
  );
}

function OutboxRow({ push }: { readonly push: InspectorOutboxPush }) {
  const hasData = Object.keys(push.data).length > 0;
  return (
    <ActivityRow
      title={push.title}
      badges={
        <>
          <Badge>{push.notification}</Badge>
          {push.audience === null ? null : <Badge>broadcast</Badge>}
          {push.noDevice ? <Badge variant="warning">no device</Badge> : null}
        </>
      }
      receiver={outboxReceiver(push)}
      time={push.createdAt}
      note={push.noDevice ? "The user has no device, so a provider would send nothing." : null}
    >
      {push.body === undefined ? null : (
        <p className="m-0 text-[13px] break-words whitespace-pre-wrap" dir="auto">
          {push.body}
        </p>
      )}
      <DetailList columns={2} items={outboxItems(push)} />
      {hasData ? <CodeBlock value={push.data} label="data" maxHeight="12rem" /> : null}
      {push.provider === undefined ? null : (
        <CodeBlock value={push.provider} label="provider fields" maxHeight="12rem" />
      )}
    </ActivityRow>
  );
}

function outboxReceiver({ userId, audience }: InspectorOutboxPush): string | undefined {
  if (userId !== null) return userId;
  if (audience === null) return undefined;
  return "group" in audience ? `group ${audience.group}` : JSON.stringify(audience.provider);
}

function outboxItems(push: InspectorOutboxPush): readonly DetailItem[] {
  const { id, entry, device, url, imageUrl, urgency, collapseKey, ttlSeconds } = push;
  return [
    { label: "Delivery ID", value: id, mono: true, copy: id },
    { label: "Entry", value: entry ?? "None", mono: entry !== null },
    ...(device === null ? [] : [{ label: "Device", value: device.platform, mono: true }]),
    ...(url === undefined ? [] : [{ label: "Opens", value: url, mono: true }]),
    ...(imageUrl === undefined ? [] : [{ label: "Picture", value: imageUrl, mono: true }]),
    { label: "Urgency", value: urgency, mono: true },
    ...(collapseKey === undefined
      ? []
      : [{ label: "Collapse key", value: collapseKey, mono: true }]),
    { label: "Worth delivering for", value: `${ttlSeconds} seconds`, mono: true },
  ];
}
