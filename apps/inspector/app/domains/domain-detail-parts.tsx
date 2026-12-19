/** Pieces of the service page: a section of graph nodes, links to other services, and value readers. */
import Link from "next/link";
import type { ReactNode } from "react";
import { Section } from "../../components/blocks/section";
import type { InspectorObject } from "../../lib/api-types";
import type { GraphNode } from "../../lib/graph-model";
import { nodeTitle } from "../../lib/graph-node-meta";
import { Count, EntityList } from "./catalog-kit";

export function NodeSection({
  id,
  title,
  description,
  nodes,
  base,
  empty,
  label = nodeTitle,
  trailing,
}: {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly nodes: readonly GraphNode[];
  readonly base: string;
  readonly empty: string;
  readonly label?: (node: GraphNode) => string;
  readonly trailing?: (node: GraphNode) => ReactNode;
}) {
  return (
    <Section
      id={id}
      title={title}
      description={description}
      actions={<Count value={nodes.length} />}
      flush
    >
      <EntityList
        empty={empty}
        rows={nodes.map((node) => ({
          key: node.id,
          href: `${base}/${encodeURIComponent(node.id)}`,
          title: label(node),
          trailing: trailing?.(node),
        }))}
      />
    </Section>
  );
}

export function DomainLinks({ ids }: { readonly ids: readonly string[] }) {
  if (ids.length === 0) return <>none</>;
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
      {ids.map((domain) => (
        <Link
          key={domain}
          href={`/domains/${encodeURIComponent(domain)}`}
          className="text-foreground underline-offset-2 hover:underline"
        >
          {domain}
        </Link>
      ))}
    </span>
  );
}

export function record(value: unknown): InspectorObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as InspectorObject)
    : undefined;
}
export function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}
