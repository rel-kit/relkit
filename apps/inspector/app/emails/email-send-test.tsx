"use client";

import { Send } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Section } from "../../components/blocks/section";
import { Button } from "../../components/ui/button";
import { createInspectorClient } from "../../lib/client";
import { actionFailure, type ActionIdentity } from "../../lib/inspector-actions";
import { createSendKey, mayHaveArrived, ranOutOfTime } from "../../lib/send-key";
import { emailDestination, sendTestEmail, type EmailDestination } from "../../lib/template-actions";
import { ConfirmationDialog } from "../confirmation-dialog";
import { fieldControlClass } from "../schema-form";

/**
 * Send test: one recipient, then a confirmation that names where the email goes. It goes through
 * the email's entry when the entry's variables are set, and to the local outbox otherwise, with
 * the missing variable named.
 */
export function EmailSendTest({
  emailId,
  input,
  identity,
  onSent,
}: {
  readonly emailId: string;
  /** The checked input of the input pane, or undefined while it does not match the schema. */
  readonly input: unknown;
  readonly identity: ActionIdentity;
  readonly onSent: () => void;
}) {
  const id = useId();
  const [to, setTo] = useState("");
  const [target, setTarget] = useState<EmailDestination>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [failure, setFailure] = useState("");
  const [sendKey] = useState(createSendKey);

  const ask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure("");
    if (input === undefined) {
      setFailure("Fix the input first: it does not match the email's schema.");
      return;
    }
    try {
      setTarget(await emailDestination(createInspectorClient(), emailId));
    } catch (error) {
      setFailure(actionFailure(error));
    }
  };

  const confirm = async () => {
    setBusy(true);
    try {
      const test = { input, to };
      const sent = await sendTestEmail(createInspectorClient(), identity, emailId, {
        ...test,
        idempotencyKey: sendKey.of(test),
      });
      sendKey.settle();
      setStatus(
        sent.destination === "entry"
          ? `Sent through the ${sent.entry} entry, with a copy in the outbox (${sent.id}).`
          : `Stored in the local outbox (${sent.id}); nothing was delivered.`,
      );
      onSent();
    } catch (error) {
      setStatus("");
      sendKey.settle(error);
      setFailure(sendFailure(error));
    } finally {
      setBusy(false);
      setTarget(undefined);
    }
  };

  return (
    <Section
      aria-labelledby={`${id}-heading`}
      title={<span id={`${id}-heading`}>Send test</span>}
      description="Sends the preview's input to one address, after you confirm where it goes."
    >
      <form className="grid min-w-0 gap-3" onSubmit={(event) => void ask(event)} noValidate>
        <label className="grid min-w-0 gap-1.5" htmlFor={`${id}-to`}>
          <span className="text-xs font-medium text-foreground">Recipient</span>
          <input
            id={`${id}-to`}
            type="email"
            autoComplete="off"
            className={fieldControlClass}
            placeholder="you@example.com"
            value={to}
            required
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        {failure === "" ? null : (
          <p className="m-0 text-xs text-danger" role="alert">
            {failure}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" isDisabled={busy || to.trim() === ""}>
            <Send aria-hidden="true" />
            Send test
          </Button>
          <span role="status" aria-live="polite" className="text-xs text-muted-foreground">
            {status}
          </span>
        </div>
      </form>
      <ConfirmationDialog
        open={target !== undefined}
        title="Send a test email?"
        description={target === undefined ? "" : describe(emailId, to, target)}
        confirmLabel={target?.destination === "entry" ? "Send test" : "Store in outbox"}
        busy={busy}
        onConfirm={() => void confirm()}
        onCancel={() => {
          setTarget(undefined);
          setStatus("Test send canceled; nothing was sent.");
        }}
      />
    </Section>
  );
}

function sendFailure(error: unknown): string {
  const check = "so the test may have been sent. Look in the outbox before you send it again.";
  if (mayHaveArrived(error)) return `No answer came, ${check}`;
  if (ranOutOfTime(error)) return `The send ran out of time, ${check}`;
  return `The test send was refused: ${actionFailure(error)}`;
}

/**
 * The dialog's sentence: where the email goes, and why the outbox when the entry is not used.
 * @returns One or two sentences.
 */
export function describe(emailId: string, to: string, target: EmailDestination): string {
  if (target.destination === "entry")
    return `${emailId} goes to ${to} through the ${target.entry} entry, and a copy is kept in the local outbox.`;
  const why =
    target.entry === null
      ? "This email has no entry."
      : target.missing.length > 0
        ? `The ${target.entry} entry is not used because ${list(target.missing)} ${target.missing.length === 1 ? "is" : "are"} not set.`
        : `The ${target.entry} entry is not used.`;
  return `${emailId} for ${to} is stored in the local outbox; nothing is delivered. ${why}`;
}

function list(names: readonly string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
