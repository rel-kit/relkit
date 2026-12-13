"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "../../components/neon/status-badge";
import { Badge } from "../../components/ui/badge";
import { createInspectorClient } from "../../lib/client";
import { formatTimestamp } from "../../lib/format";
import { actionFailure } from "../../lib/inspector-actions";
import { emailOutbox, type Outbox, type OutboxEmail } from "../../lib/template-actions";

/**
 * The Outbox tab: each email the local outbox holds, newest first, with its status, scheduled
 * time, entry key and rendered body. An application started with `relkit start` keeps no
 * outbox, and the tab says so.
 */
export function EmailOutbox({ refresh }: { readonly refresh: number }) {
  const [outbox, setOutbox] = useState<Outbox>();
  const [failure, setFailure] = useState("");

  useEffect(() => {
    let current = true;
    emailOutbox(createInspectorClient())
      .then((next) => {
        if (current) setOutbox(next);
      })
      .catch((error: unknown) => {
        if (current) setFailure(actionFailure(error));
      });
    return () => {
      current = false;
    };
  }, [refresh]);

  if (failure !== "")
    return (
      <p className="m-0 text-xs text-danger" role="alert">
        The outbox could not be read: {failure}
      </p>
    );
  if (outbox === undefined)
    return <p className="m-0 text-xs text-muted-foreground">Reading the outbox…</p>;
  if (!outbox.available)
    return <p className="m-0 text-[13px] text-muted-foreground">{outbox.reason}</p>;
  if (outbox.emails.length === 0)
    return (
      <p className="m-0 text-[13px] text-muted-foreground">
        The outbox is empty. Emails a handler sends under <code>relkit dev</code> and test sends
        appear here.
      </p>
    );
  const emails = [...outbox.emails].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <ol className="m-0 grid list-none gap-2 p-0" aria-label="Outbox emails">
      {emails.map((email) => (
        <OutboxRow key={email.id} email={email} />
      ))}
    </ol>
  );
}

function OutboxRow({ email }: { readonly email: OutboxEmail }) {
  return (
    <li className="min-w-0 rounded-md border border-border">
      <details>
        <summary className="flex min-w-0 cursor-default flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs">
          <span className="min-w-0 flex-1 truncate font-medium text-foreground">
            {email.subject}
          </span>
          <StatusBadge tone={tone(email.status)} label={email.status} />
          {email.test ? <Badge>test</Badge> : null}
          {email.entry === null ? null : <Badge>entry: {email.entry}</Badge>}
          <span className="font-mono text-[11px] text-muted-foreground">{email.to.join(", ")}</span>
        </summary>
        <div className="grid min-w-0 gap-2 border-t border-border p-3">
          <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="m-0 font-mono">{email.email}</dd>
            <dt className="text-muted-foreground">From</dt>
            <dd className="m-0 font-mono break-all">{email.from}</dd>
            <dt className="text-muted-foreground">Stored</dt>
            <dd className="m-0 font-mono">{formatTimestamp(email.createdAt)}</dd>
            {email.scheduledAt === undefined ? null : (
              <>
                <dt className="text-muted-foreground">Scheduled for</dt>
                <dd className="m-0 font-mono">{formatTimestamp(email.scheduledAt)}</dd>
              </>
            )}
          </dl>
          <iframe
            className="block h-80 w-full rounded-sm border border-border bg-white"
            sandbox=""
            srcDoc={email.html}
            title={`Body of ${email.subject}`}
          />
        </div>
      </details>
    </li>
  );
}

function tone(status: OutboxEmail["status"]) {
  return status === "sent" ? "success" : status === "scheduled" ? "info" : "neutral";
}
