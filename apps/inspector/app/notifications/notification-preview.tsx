"use client";

import { useId, type ReactNode } from "react";
import { CodeBlock } from "../../components/blocks/code-block";
import { DetailList, type DetailItem } from "../../components/blocks/details";
import type {
  InspectorNotificationPreview,
  InspectorNotificationText,
} from "../../lib/notification.types";

/**
 * What the notification says to a user, in one language: the item in the inbox and the push, side
 * by side. A channel it does not use says so.
 */
export function NotificationPreviewPane({
  preview: { locale, inbox, push },
  broadcast,
}: {
  readonly preview: InspectorNotificationPreview;
  readonly broadcast: boolean;
}) {
  return (
    <div className="@container min-w-0">
      <div className="grid min-w-0 items-start gap-3 @2xl:grid-cols-2">
        <ChannelPreview
          title="Inbox item"
          text={inbox}
          locale={locale}
          unused={
            broadcast
              ? "A broadcast is a push alone, so it has no inbox item."
              : "This notification does not use the inbox."
          }
        />
        <ChannelPreview
          title="Push"
          text={push}
          locale={locale}
          unused="This notification is not pushed."
          items={
            push === null
              ? []
              : [
                  { label: "Urgency", value: push.urgency, mono: true },
                  ...(push.collapseKey === null
                    ? []
                    : [{ label: "Collapse key", value: push.collapseKey, mono: true }]),
                ]
          }
        >
          {push === null || push.provider === null ? null : (
            <Json label="Provider fields" value={push.provider} />
          )}
        </ChannelPreview>
      </div>
    </div>
  );
}

function ChannelPreview({
  title,
  text,
  locale,
  unused,
  items = [],
  children,
}: {
  readonly title: string;
  readonly text: InspectorNotificationText | null;
  readonly locale: string;
  /** What is shown for a channel the notification does not use. */
  readonly unused: string;
  readonly items?: readonly DetailItem[];
  readonly children?: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 rounded-md border border-border">
      <h3
        id={id}
        className="m-0 border-b border-border px-3 py-1.5 text-xs font-medium text-muted-foreground"
      >
        {title}
      </h3>
      {text === null ? (
        <p className="m-0 p-3 text-xs text-muted-foreground">{unused}</p>
      ) : (
        <div className="grid min-w-0 gap-3 p-3">
          <div lang={locale} className="grid min-w-0 gap-1 text-[13px] leading-5 break-words">
            <p className="m-0 font-medium text-foreground" dir="auto" data-testid="channel-title">
              {text.title}
            </p>
            {text.body === null ? null : (
              <p className="m-0 whitespace-pre-wrap text-muted-foreground" dir="auto">
                {text.body}
              </p>
            )}
          </div>
          <DetailList items={[...textItems(text), ...items]} />
          {Object.keys(text.data).length === 0 ? null : <Json label="Data" value={text.data} />}
          {children}
        </div>
      )}
    </section>
  );
}

function textItems({ url, imageUrl }: InspectorNotificationText): readonly DetailItem[] {
  return [
    { label: "Opens", value: url ?? "Nothing", mono: url !== null },
    ...(imageUrl === null ? [] : [{ label: "Picture", value: imageUrl, mono: true }]),
  ];
}

function Json({ label, value }: { readonly label: string; readonly value: unknown }) {
  return (
    <div className="grid min-w-0 gap-1">
      <p className="m-0 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <CodeBlock value={value} label={label.toLowerCase()} maxHeight="12rem" />
    </div>
  );
}
