import { Section } from "../components/blocks/section";
import { StatusBadge, statusTone } from "../components/neon/status-badge";
import type { InspectorObject } from "../lib/api-types";
import { databaseCalls } from "../lib/database-calls";
import { formatDuration } from "../lib/format";

/**
 * The Database tab of a trace or request: each database call with its operation, entity, label,
 * outcome, duration, change counts and recorded statement texts. Parameter values are never shown.
 */
export function DatabasePanel({ spans }: { readonly spans: readonly InspectorObject[] }) {
  const calls = databaseCalls(spans);
  if (calls.length === 0) return null;
  const statements = calls.reduce((total, call) => total + call.statements.length, 0);
  return (
    <Section
      id="database"
      title="Database"
      description="Database calls of this work, their statements, and what they changed. Parameter values are never recorded here."
      actions={
        <span className="font-mono text-[11px] text-muted-foreground">
          {calls.length} {calls.length === 1 ? "call" : "calls"} · {statements}{" "}
          {statements === 1 ? "statement" : "statements"}
        </span>
      }
      flush
    >
      <ol className="m-0 list-none p-0" aria-label="Database calls">
        {calls.map((call) => (
          <li key={call.spanId} className="border-b border-border/60 px-4 py-3 last:border-b-0">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-mono font-semibold">{call.operation}</span>
              {call.entity ? (
                <span className="font-mono text-muted-foreground">{call.entity}</span>
              ) : null}
              {call.label ? (
                <span className="rounded bg-muted px-1.5 font-mono text-[11px]">{call.label}</span>
              ) : null}
              <StatusBadge tone={statusTone(call.outcome)} label={call.outcome} />
              {call.durationMs !== undefined ? (
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatDuration(call.durationMs)}
                </span>
              ) : null}
              {Object.entries(call.counts).map(([key, value]) => (
                <span key={key} className="font-mono text-[11px] text-muted-foreground">
                  {key} {value}
                </span>
              ))}
            </div>
            {call.statements.length === 0 ? null : (
              <ul className="mt-2 list-none p-0">
                {call.statements.map((statement, index) => (
                  <li
                    key={index}
                    className="flex gap-3 font-mono text-[11.5px] leading-5"
                    data-failed={statement.failed || undefined}
                  >
                    <span className="w-16 shrink-0 text-right text-muted-foreground tabular-nums">
                      {statement.durationMs === undefined
                        ? ""
                        : formatDuration(statement.durationMs)}
                    </span>
                    <code className="min-w-0 break-all">{statement.text}</code>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </Section>
  );
}
