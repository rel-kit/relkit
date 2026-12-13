"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Section } from "../../components/blocks/section";
import { Badge } from "../../components/ui/badge";
import { createInspectorClient } from "../../lib/client";
import { actionFailure } from "../../lib/inspector-actions";
import { graphIdentity, renderPdf, type PdfRender } from "../../lib/template-actions";
import {
  fileSource,
  sizeLabel,
  templateNode,
  themeField,
  type PdfSize,
} from "../../lib/template-model";
import { useInspectorGraph } from "../../lib/use-graph";
import { DetailLayout } from "../detail-layout";
import { DetailPending, GraphAction, MetaItem } from "../domains/catalog-kit";
import { SourceLink } from "../source-link";
import { TemplateInput } from "../template-input";
import { PdfViewer, type PdfTheme } from "./pdf-viewer";

/**
 * The PDF page: the input pane and the PDF rendered in the application process, shown in the
 * blob viewer. Nothing is written to a bucket; Download saves the bytes in the browser. A new
 * generation, such as the development reload after a template is saved, renders it again.
 */
export function PdfDetailClient() {
  const id = useParams<{ id: string }>()?.id ?? "";
  const pdfId = decodeURIComponent(id);
  const { source, loading, error } = useInspectorGraph();
  const node = templateNode(source, "pdf", pdfId);
  const identity = graphIdentity(source);
  const declared: PdfSize = node?.size === "letter" ? "letter" : "a4";
  const [size, setSize] = useState<PdfSize>();
  const [theme, setTheme] = useState<PdfTheme>("light");
  const [fit, setFit] = useState(true);
  const [input, setInput] = useState<unknown>();
  const [pdf, setPdf] = useState<PdfRender>();
  const [failure, setFailure] = useState("");
  const [rendering, setRendering] = useState(false);
  const sequence = useRef(0);
  const generationId = identity?.generationId;
  const graphHash = identity?.graphHash;
  const chosen = size ?? declared;
  const themeValues = themeField(node?.input);
  const light = themeValues?.light;
  const dark = themeValues?.dark;
  const hasTheme = themeValues !== undefined;
  const override = useMemo(
    () => (hasTheme ? { theme: theme === "dark" ? dark : light } : undefined),
    [dark, hasTheme, light, theme],
  );
  const onInput = useCallback((next: unknown) => setInput(next), []);

  useEffect(() => {
    if (input === undefined || generationId === undefined || graphHash === undefined) return;
    const turn = ++sequence.current;
    setRendering(true);
    renderPdf(
      createInspectorClient(),
      { generationId, graphHash },
      pdfId,
      input,
      chosen === declared ? {} : { size: chosen },
    )
      .then((next) => {
        if (turn !== sequence.current) return;
        setPdf(next);
        setFailure("");
      })
      .catch((cause: unknown) => {
        if (turn === sequence.current) setFailure(actionFailure(cause));
      })
      .finally(() => {
        if (turn === sequence.current) setRendering(false);
      });
  }, [chosen, declared, generationId, graphHash, input, pdfId]);

  const download = useCallback(() => {
    if (input === undefined || identity === undefined) return;
    renderPdf(createInspectorClient(), identity, pdfId, input, {
      ...(chosen === declared ? {} : { size: chosen }),
      download: true,
    })
      .then((full) => save(full))
      .catch((cause: unknown) => setFailure(actionFailure(cause)));
  }, [chosen, declared, identity, input, pdfId]);

  if (node === undefined || identity === undefined)
    return (
      <DetailPending
        failed={error || (!loading && source !== undefined && node === undefined)}
        failedTitle={`The graph has no PDF ${pdfId}.`}
        loadingLabel="Loading PDF…"
      />
    );

  return (
    <DetailLayout
      header={{
        kicker: "PDF",
        title: <span className="font-mono">{node.id}</span>,
        badges: <Badge>{sizeLabel(declared)}</Badge>,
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
    >
      <TemplateInput node={node} onInput={onInput} {...(override ? { override } : {})} />
      <Section
        id="pdf-preview"
        title="Preview"
        aria-busy={rendering}
        actions={
          <span role="status" aria-live="polite" className="text-[11px] text-muted-foreground">
            {rendering ? "Rendering…" : ""}
          </span>
        }
      >
        <div className="grid min-w-0 gap-3">
          {failure === "" ? null : (
            <p className="m-0 text-xs text-danger" role="alert">
              The PDF did not render: {failure}
            </p>
          )}
          {pdf === undefined ? (
            failure === "" ? (
              <p className="m-0 text-xs text-muted-foreground">Rendering the PDF…</p>
            ) : null
          ) : (
            <PdfViewer
              pdfId={node.id}
              pdf={pdf}
              declaredSize={declared}
              size={chosen}
              theme={theme}
              themeField={hasTheme}
              fit={fit}
              onSize={setSize}
              onTheme={setTheme}
              onFit={setFit}
              onDownload={download}
            />
          )}
        </div>
      </Section>
    </DetailLayout>
  );
}

/** Saves a rendered PDF under its file name. */
function save(pdf: PdfRender): void {
  if (pdf.content === undefined) return;
  const bytes = Uint8Array.from(atob(pdf.content), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = pdf.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
