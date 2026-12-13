"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Section } from "../../components/blocks/section";
import { Badge } from "../../components/ui/badge";
import { ContentTabs } from "../../components/ui/tabs";
import { createInspectorClient } from "../../lib/client";
import { actionFailure } from "../../lib/inspector-actions";
import { graphIdentity, renderEmail, type EmailPreview } from "../../lib/template-actions";
import { fileSource, templateNode } from "../../lib/template-model";
import { useInspectorGraph } from "../../lib/use-graph";
import { DetailLayout } from "../detail-layout";
import { DetailPending, GraphAction, MetaItem } from "../domains/catalog-kit";
import { SourceLink } from "../source-link";
import { TemplateInput } from "../template-input";
import { EmailOutbox } from "./email-outbox";
import { EmailPreviewPane } from "./email-preview";
import { EmailSendTest } from "./email-send-test";

/**
 * The email page: the input pane, the preview rendered in the application process, Send test
 * and the Outbox tab. A new generation, such as the development reload after a template is
 * saved, renders the open preview again.
 */
export function EmailDetailClient() {
  const id = useParams<{ id: string }>()?.id ?? "";
  const emailId = decodeURIComponent(id);
  const { source, loading, error } = useInspectorGraph();
  const node = templateNode(source, "email", emailId);
  const identity = graphIdentity(source);
  const [input, setInput] = useState<unknown>();
  const [preview, setPreview] = useState<EmailPreview>();
  const [failure, setFailure] = useState("");
  const [rendering, setRendering] = useState(false);
  const [outboxRefresh, setOutboxRefresh] = useState(0);
  const sequence = useRef(0);
  const generationId = identity?.generationId;
  const graphHash = identity?.graphHash;

  const onInput = useCallback((next: unknown) => setInput(next), []);

  useEffect(() => {
    if (input === undefined || generationId === undefined || graphHash === undefined) return;
    const turn = ++sequence.current;
    setRendering(true);
    renderEmail(createInspectorClient(), { generationId, graphHash }, emailId, input)
      .then((next) => {
        if (turn !== sequence.current) return;
        setPreview(next);
        setFailure("");
      })
      .catch((cause: unknown) => {
        if (turn === sequence.current) setFailure(actionFailure(cause));
      })
      .finally(() => {
        if (turn === sequence.current) setRendering(false);
      });
  }, [emailId, generationId, graphHash, input]);

  if (node === undefined || identity === undefined)
    return (
      <DetailPending
        failed={error || (!loading && source !== undefined && node === undefined)}
        failedTitle={`The graph has no email ${emailId}.`}
        loadingLabel="Loading email…"
      />
    );

  return (
    <DetailLayout
      header={{
        kicker: "Email",
        title: <span className="font-mono">{node.id}</span>,
        badges: node.profile === undefined ? null : <Badge>{node.profile}</Badge>,
        description: "Previews render in the application process, with the production renderer.",
        meta: (
          <>
            <MetaItem label="id" copy={node.id}>
              {node.id}
            </MetaItem>
            {node.domainId ? (
              <MetaItem label="domain">
                <Link
                  href={`/domains/${encodeURIComponent(node.domainId)}`}
                  className="underline-offset-2 hover:underline"
                >
                  {node.domainId}
                </Link>
              </MetaItem>
            ) : null}
            <SourceLink source={node.source} />
            <SourceLink source={fileSource(node.template)} />
          </>
        ),
        actions: <GraphAction id={node.id} />,
      }}
      aside={
        <EmailSendTest
          emailId={node.id}
          input={input}
          identity={identity}
          onSent={() => setOutboxRefresh((count) => count + 1)}
        />
      }
    >
      <TemplateInput node={node} onInput={onInput} />
      <Section
        id="email-preview"
        title="Preview"
        aria-busy={rendering}
        actions={
          <span role="status" aria-live="polite" className="text-[11px] text-muted-foreground">
            {rendering ? "Rendering…" : ""}
          </span>
        }
      >
        <ContentTabs
          label="Email page"
          items={[
            {
              id: "preview",
              label: "Preview",
              content: (
                <div className="grid min-w-0 gap-3">
                  {failure === "" ? null : (
                    <p className="m-0 text-xs text-danger" role="alert">
                      The email did not render: {failure}
                    </p>
                  )}
                  {preview === undefined ? (
                    failure === "" ? (
                      <p className="m-0 text-xs text-muted-foreground">Rendering the email…</p>
                    ) : null
                  ) : (
                    <EmailPreviewPane emailId={node.id} preview={preview} />
                  )}
                </div>
              ),
            },
            {
              id: "outbox",
              label: "Outbox",
              content: <EmailOutbox refresh={outboxRefresh} />,
            },
          ]}
        />
      </Section>
    </DetailLayout>
  );
}
