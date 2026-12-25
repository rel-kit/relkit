"use client";

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { formatTimestamp, utcTimestamp } from "../../lib/format";
import type { LiveRead } from "../../lib/use-live-read";

/** One row of the Deliveries or the Outbox tab: a summary line that opens to its details. */
export function ActivityRow({
  title,
  badges,
  receiver,
  time,
  note,
  children,
}: {
  readonly title: string;
  readonly badges: ReactNode;
  readonly receiver?: string | undefined;
  /** ISO 8601 time of the row. */
  readonly time: string;
  /** Text under the line, such as why a call failed. */
  readonly note?: string | null;
  readonly children: ReactNode;
}) {
  return (
    <li className="min-w-0 rounded-md border border-border">
      <details className="group">
        <summary className="flex min-w-0 cursor-default list-none items-start gap-2 rounded-md px-3 py-2 text-xs outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="mt-1 size-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
          />
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 flex-[1_1_12rem] truncate font-medium text-foreground">
                {title}
              </span>
              {badges}
              {receiver === undefined ? null : (
                <span className="min-w-0 max-w-full truncate font-mono text-[11px] text-muted-foreground">
                  {receiver}
                </span>
              )}
              <time
                className="font-mono text-[11px] whitespace-nowrap text-muted-foreground tabular-nums"
                dateTime={time}
                title={utcTimestamp(time)}
              >
                {formatTimestamp(time)}
              </time>
            </span>
            {note ? <span className="break-words text-muted-foreground">{note}</span> : null}
          </span>
        </summary>
        <div className="grid min-w-0 gap-3 border-t border-border p-3">{children}</div>
      </details>
    </li>
  );
}

/** A line in place of a list: an empty one, or why the application has none. */
export function ActivityNote({ children }: { readonly children: ReactNode }) {
  return <p className="m-0 max-w-prose text-[13px] text-muted-foreground">{children}</p>;
}

/** What stands above a list, or in its place while nothing was read: the failure, or the wait. */
export function ReadStatus({
  noun,
  read,
}: {
  readonly noun: string;
  readonly read: LiveRead<unknown>;
}) {
  if (read.failure !== "")
    return (
      <p className="m-0 text-xs text-danger" role="alert">
        The {noun} could not be read: {read.failure}
      </p>
    );
  if (read.value !== undefined) return null;
  return <p className="m-0 text-xs text-muted-foreground">Reading the {noun}…</p>;
}
