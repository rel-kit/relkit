"use client";

import { useEffect, useState } from "react";
import { FailedState, LoadingRows } from "../../components/blocks/block-state";
import { PageHeader } from "../../components/blocks/page-header";
import { Section } from "../../components/blocks/section";
import { EmptyState } from "../../components/neon/empty-state";
import { createInspectorClient } from "../../lib/client";
import { databaseServices, type DatabaseServiceView } from "../../lib/database-services";

const DESCRIPTION =
  "Database services from the active graph: the entry each opens from, and its entities, tables, fields and methods. Connection values are never shown.";

/** The Database page: every database service and its entities. */
export function DatabaseClient() {
  const [services, setServices] = useState<readonly DatabaseServiceView[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    createInspectorClient()
      .graph()
      .then((graph) => mounted && setServices(databaseServices(graph.nodes ?? [])))
      .catch(() => mounted && setFailed(true));
    return () => {
      mounted = false;
    };
  }, []);
  return (
    <div className="route-page">
      <PageHeader title="Database" description={DESCRIPTION} />
      {failed ? (
        <FailedState title="The application graph could not be read." />
      ) : services === undefined ? (
        <LoadingRows label="Loading database services" />
      ) : services.length === 0 ? (
        <EmptyState title="The application declares no database service." />
      ) : (
        services.map((service) => (
          <Section
            key={service.id}
            id={`database-${service.id}`}
            title={service.id}
            description={`${service.module} · entry database.${service.entry} · ${service.entities.length} ${service.entities.length === 1 ? "entity" : "entities"}`}
            flush
          >
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Repository</th>
                  <th className="px-4 py-2 font-medium">Entity</th>
                  <th className="px-4 py-2 font-medium">Table</th>
                  <th className="px-4 py-2 font-medium">Fields</th>
                  <th className="px-4 py-2 font-medium">Methods</th>
                </tr>
              </thead>
              <tbody>
                {service.entities.map((entity) => (
                  <tr key={entity.repository} className="border-t border-border/60 align-top">
                    <td className="px-4 py-2 font-mono">
                      {entity.repository}
                      {entity.owner === undefined ? null : (
                        <span className="mt-0.5 block font-sans text-[11px] text-muted-foreground">
                          Read-only · from {entity.owner.service} ({entity.owner.package})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 font-mono">{entity.entity}</td>
                    <td className="px-4 py-2 font-mono text-muted-foreground">{entity.table}</td>
                    <td className="px-4 py-2 font-mono text-[11.5px]">
                      {entity.fields
                        .map(
                          (field) =>
                            `${field.name}: ${field.kind}${field.primary ? " (primary)" : field.unique ? " (unique)" : ""}`,
                        )
                        .join(", ")}
                    </td>
                    <td className="px-4 py-2 font-mono text-[11.5px]">
                      {entity.methods.join(", ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        ))
      )}
    </div>
  );
}
