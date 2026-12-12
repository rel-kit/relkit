"use client";

import { useCallback } from "react";
import type { InspectorObject, InspectorPage, InspectorQuery } from "../lib/api-types";
import { createInspectorClient } from "../lib/client";
import { DetailList } from "../components/blocks/details";
import { Badge } from "../components/ui/badge";
import { sizeLabel, templateFields, type TemplateKind } from "../lib/template-model";
import { ResourceTable, type ResourceTableItem } from "./resource-table";

interface TemplateItem extends ResourceTableItem {
  readonly domain: string;
  readonly examples: number;
  readonly template: string;
  readonly size: string;
}

const COPY = {
  email: {
    title: "Emails",
    description: "Emails the application declares, with their input, examples and template.",
    noun: "emails",
    declare: "Declare an email with `defineEmail` and it appears here.",
    openLabel: "Open email",
  },
  pdf: {
    title: "PDFs",
    description: "PDFs the application declares, with their input, examples, template and size.",
    noun: "PDFs",
    declare: "Declare a PDF with `definePdf` and it appears here.",
    openLabel: "Open PDF",
  },
} as const;

/** The Emails or PDFs page: each descriptor of the graph, with a link to its preview. */
export function TemplateList({ kind }: { readonly kind: TemplateKind }) {
  const collection = kind === "email" ? "emails" : "pdfs";
  const copy = COPY[kind];
  const load = useCallback(
    async (query: InspectorQuery): Promise<InspectorPage<TemplateItem>> => {
      const page = await createInspectorClient().list<InspectorObject>(collection, query);
      return {
        ...page,
        items: page.items.map((node) => {
          const fields = templateFields(node, kind);
          return {
            id: fields.id,
            domain: fields.domainId || "—",
            examples: fields.examples.length,
            template: fields.template,
            size: fields.size === undefined ? "" : sizeLabel(fields.size),
          };
        }),
      };
    },
    [collection, kind],
  );
  return (
    <ResourceTable
      title={copy.title}
      description={copy.description}
      noun={copy.noun}
      declare={copy.declare}
      load={load}
      columns={[
        {
          key: "domain",
          label: "Domain",
          render: (item) => <Badge>{item.domain}</Badge>,
        },
        {
          key: "examples",
          label: "Examples",
          render: (item) => (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {item.examples}
            </span>
          ),
        },
        ...(kind === "pdf"
          ? [
              {
                key: "size",
                label: "Size",
                render: (item: TemplateItem) => (
                  <span className="font-mono text-xs text-muted-foreground">{item.size}</span>
                ),
              },
            ]
          : []),
        {
          key: "template",
          label: "Template",
          render: (item) => (
            <span className="font-mono text-[11px] whitespace-nowrap text-muted-foreground">
              {item.template}
            </span>
          ),
        },
      ]}
      href={(item) => `/${collection}/${encodeURIComponent(item.id)}`}
      openLabel={copy.openLabel}
      details={(item) => (
        <DetailList
          columns={2}
          items={[
            { label: "ID", value: item.id, mono: true, copy: item.id },
            { label: "Domain", value: item.domain, mono: true },
            { label: "Examples", value: String(item.examples), mono: true },
            { label: "Template", value: item.template, mono: true },
          ]}
        />
      )}
    />
  );
}
