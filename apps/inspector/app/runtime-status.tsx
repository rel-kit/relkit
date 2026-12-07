"use client";

import { Send } from "lucide-react";
import { FailedState, LoadingRows } from "../components/blocks/block-state";
import { EmptyState } from "../components/neon/empty-state";
import { StatusBadge } from "../components/neon/status-badge";
import type { InspectorObject } from "../lib/api-types";
import { exportCounters } from "../lib/overview-export";
import { useRuntimeMetadata } from "../lib/use-runtime-metadata";
import { LiveHistoryStatus } from "./history-status";
import { HeadedSection } from "./overview/headed-section";

/**
 * Telemetry export status.
 * @param props.history - Overview reports history storage in its health strip instead.
 */
export function RuntimeStatus({ history = true }: { readonly history?: boolean }) {
  return (
    <>
      {history && <LiveHistoryStatus />}
      <RuntimeMetadata />
    </>
  );
}

function RuntimeMetadata() {
  const state = useRuntimeMetadata();
  if (state.loading) return <LoadingRows label="Loading runtime metadata" rows={3} />;
  if (state.failed || state.value === undefined)
    return (
      <FailedState
        title="Runtime metadata is unavailable."
        description="Exporters are read from the running application; they return when it connects."
      />
    );
  return <Telemetry value={record(state.value.telemetry)} />;
}

function Telemetry({ value }: { readonly value?: InspectorObject | undefined }) {
  const sampling = record(value?.sampling);
  const exporters = records(value?.exporters);
  const counters = exportCounters(value);
  return (
    <HeadedSection
      aria-labelledby="telemetry-export-heading"
      kicker="APPLICATION EXPORT STATUS"
      title="External exporters"
      flush
      actions={
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {exporters.length}
        </span>
      }
    >
      {counters.length === 0 ? null : (
        <>
          <p className="m-0 border-b border-border/60 px-4 py-2 text-xs text-muted-foreground">
            Local capture is bounded. External traces sample at{" "}
            <span className="font-mono text-foreground">{percent(sampling?.traceRate)}</span>; logs
            start at{" "}
            <span className="font-mono text-foreground">
              {text(sampling?.minimumLogLevel, "info")}
            </span>
            ; errors and diagnostics are always selected.
          </p>
          <ul className="m-0 list-none border-b border-border/60 p-0 py-1">
            {counters.map((item) => (
              <Metric key={item.label} label={item.label} value={item.value} tone={item.tone} />
            ))}
          </ul>
        </>
      )}
      {exporters.length === 0 ? (
        <EmptyState
          variant="bare"
          size="sm"
          icon={<Send />}
          title="No external exporter configured."
        />
      ) : (
        <ul className="m-0 list-none p-0">
          {exporters.map((item) => (
            <li
              className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-2 last:border-b-0"
              key={text(item.name, JSON.stringify(item))}
            >
              <span className="flex min-w-0 flex-col">
                <code className="truncate bg-transparent p-0 text-xs text-foreground">
                  {text(item.name, "Exporter")}
                </code>
                <span className="truncate font-mono text-[11px] text-muted-foreground tabular-nums">
                  {text(item.integrationId, "integration unavailable")} · exported{" "}
                  {count(item.exported)} · not exported {count(item.droppedRecords)}
                </span>
              </span>
              <StatusBadge
                tone={item.healthy === true ? "success" : "warning"}
                label={item.healthy === true ? "Healthy" : "Degraded"}
              />
            </li>
          ))}
        </ul>
      )}
    </HeadedSection>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  readonly label: string;
  readonly value: string;
  readonly tone?: "danger" | undefined;
}) {
  return (
    <li className="flex min-w-0 items-baseline justify-between gap-3 px-4 py-1">
      <span className="min-w-0 truncate text-xs text-muted-foreground">{label}</span>
      <span
        className={
          tone === "danger"
            ? "m-0 font-mono text-xs text-danger tabular-nums"
            : "m-0 font-mono text-xs text-foreground tabular-nums"
        }
      >
        {value}
      </span>
    </li>
  );
}
function record(value: unknown): InspectorObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as InspectorObject)
    : undefined;
}
function records(value: unknown): InspectorObject[] {
  return Array.isArray(value) ? value.flatMap((item) => (record(item) ? [record(item)!] : [])) : [];
}
function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value !== "" ? value : fallback;
}
function count(value: unknown): string {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value.toLocaleString("en-US")
    : "0";
}
function percent(value: unknown): string {
  return typeof value === "number" && value >= 0 && value <= 1
    ? `${Math.round(value * 100)}%`
    : "100%";
}
