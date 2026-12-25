"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { FailedState } from "../../components/blocks/block-state";
import { Section } from "../../components/blocks/section";
import { Badge } from "../../components/ui/badge";
import { knownLocale, notificationFields } from "../../lib/notification-model";
import { graphIdentity } from "../../lib/template-actions";
import { useInspectorGraph } from "../../lib/use-graph";
import { DetailLayout } from "../detail-layout";
import { DetailPending, GraphAction, MetaItem } from "../domains/catalog-kit";
import { SourceLink } from "../source-link";
import { TemplateInput } from "../template-input";
import { LanguageSelect } from "./language-select";
import { NotificationActivity } from "./notification-activity";
import { NotificationDefinition } from "./notification-definition";
import { NotificationPreviewPane } from "./notification-preview";
import { BroadcastSendNote, NotificationSendTest } from "./notification-send-test";
import { useNotificationDetail, useNotificationPreview } from "./use-notification-preview";

/**
 * The notification page: the input pane, what each channel says, Send test, and the latest
 * deliveries with the local outbox. The form is built from the notification's own read, since the
 * graph's answers leave out an input field named `body`.
 */
export function NotificationDetailClient() {
  const id = useParams<{ id: string }>()?.id ?? "";
  const notificationId = decodeURIComponent(id);
  const { source, loading, error } = useInspectorGraph();
  const node = source?.nodes?.find(
    (item) => item.kind === "notification" && item.id === notificationId,
  );
  const identity = graphIdentity(source);
  const [input, setInput] = useState<unknown>();
  const [chosen, setChosen] = useState("");
  const [refresh, setRefresh] = useState(0);
  const onInput = useCallback((next: unknown) => setInput(next), []);
  const { detail, failure: unread } = useNotificationDetail(notificationId, identity?.generationId);
  const locale = detail === undefined ? "" : knownLocale(detail, chosen);
  const { preview, problems, failure, isRendering } = useNotificationPreview({
    notificationId,
    identity,
    input,
    locale,
  });

  if (node === undefined || identity === undefined || (detail === undefined && unread === ""))
    return (
      <DetailPending
        failed={error || (!loading && source !== undefined && node === undefined)}
        failedTitle={`The graph has no notification ${notificationId}.`}
        loadingLabel="Loading notification…"
      />
    );
  if (detail === undefined)
    return (
      <div className="route-page">
        <FailedState title={`${notificationId} could not be read.`} description={unread} />
      </div>
    );

  const { domainId } = notificationFields(node);
  return (
    <DetailLayout
      header={{
        kicker: "Notification",
        title: <span className="font-mono">{detail.id}</span>,
        badges: (
          <>
            {detail.channels.map((channel) => (
              <Badge key={channel}>{channel}</Badge>
            ))}
            {detail.broadcast ? <Badge>broadcast</Badge> : null}
          </>
        ),
        description: "Previews are written in the application process and store nothing.",
        meta: (
          <>
            <MetaItem label="id" copy={detail.id}>
              {detail.id}
            </MetaItem>
            {domainId ? (
              <MetaItem label="domain">
                <Link
                  href={`/domains/${encodeURIComponent(domainId)}`}
                  className="underline-offset-2 hover:underline"
                >
                  {domainId}
                </Link>
              </MetaItem>
            ) : null}
            <SourceLink source={node.source} />
          </>
        ),
        actions: <GraphAction id={detail.id} />,
      }}
      aside={
        <>
          {detail.broadcast ? (
            <BroadcastSendNote />
          ) : (
            <NotificationSendTest
              notification={detail}
              input={input}
              identity={identity}
              onSent={() => setRefresh((count) => count + 1)}
            />
          )}
          <NotificationDefinition notification={detail} />
        </>
      }
    >
      <TemplateInput
        node={{ kind: "notification", input: detail.input, examples: detail.examples }}
        problems={problems}
        onInput={onInput}
      />
      <Section
        id="notification-preview"
        title="Preview"
        aria-busy={isRendering}
        actions={
          <span role="status" aria-live="polite" className="text-[11px] text-muted-foreground">
            {isRendering ? "Rendering…" : ""}
          </span>
        }
      >
        <div className="grid min-w-0 gap-3">
          {detail.locales.length > 1 ? (
            <LanguageSelect
              className="w-40"
              locales={detail.locales}
              value={locale === "" ? detail.defaultLocale : locale}
              onChange={setChosen}
            />
          ) : null}
          {failure === "" ? null : (
            <p
              className="m-0 text-xs text-danger"
              {...(problems.length === 0 ? { role: "alert" } : {})}
            >
              The notification was not written: {failure}
            </p>
          )}
          {preview === undefined && failure === "" ? (
            <p className="m-0 text-xs text-muted-foreground">
              {isRendering
                ? "Writing the notification…"
                : "The preview appears here once the input matches the schema."}
            </p>
          ) : null}
          {preview === undefined ? null : (
            <NotificationPreviewPane preview={preview} broadcast={detail.broadcast} />
          )}
        </div>
      </Section>
      <NotificationActivity notificationId={detail.id} refresh={refresh} />
    </DetailLayout>
  );
}
