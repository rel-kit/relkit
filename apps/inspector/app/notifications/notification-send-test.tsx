"use client";

import { Send } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { DetailList } from "../../components/blocks/details";
import { Section } from "../../components/blocks/section";
import { Button } from "../../components/ui/button";
import { createInspectorClient } from "../../lib/client";
import type { ActionIdentity } from "../../lib/inspector-actions";
import { sendTestNotification } from "../../lib/notification-actions";
import {
  knownLocale,
  notificationFailure,
  sendDescription,
  sentTexts,
} from "../../lib/notification-model";
import type {
  InspectorNotification,
  InspectorNotificationSent,
} from "../../lib/notification.types";
import { createSendKey, mayHaveArrived, ranOutOfTime } from "../../lib/send-key";
import { ConfirmationDialog } from "../confirmation-dialog";
import { fieldControlClass } from "../schema-form";
import { LanguageSelect } from "./language-select";

/** The most characters of a user ID, as a send takes them. */
const MAX_USER_ID = 255;

/**
 * Send test: one user ID, then a confirmation that says what happens on each channel. The test is
 * a handler's send, so the user's preferences and devices decide what they get.
 */
export function NotificationSendTest({
  notification,
  input,
  identity,
  onSent,
}: {
  readonly notification: InspectorNotification;
  /** The checked input of the input pane, or undefined while it does not match the schema. */
  readonly input: unknown;
  readonly identity: ActionIdentity;
  readonly onSent: () => void;
}) {
  const id = useId();
  const [userId, setUserId] = useState("");
  const [chosen, setChosen] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [sent, setSent] = useState<InspectorNotificationSent>();
  const [failure, setFailure] = useState("");
  const [sendKey] = useState(createSendKey);
  const receiver = userId.trim();
  const locale = knownLocale(notification, chosen);

  const ask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (receiver === "") return;
    if (input === undefined) {
      setFailure("Fix the input first: it does not match the notification's schema.");
      return;
    }

    setFailure("");
    setAsking(true);
  };

  const confirm = async () => {
    setBusy(true);
    setSent(undefined);
    setStatus("");
    try {
      const test = { input, userId: receiver, ...(locale === "" ? {} : { locale }) };
      const answer = await sendTestNotification(
        createInspectorClient(),
        identity,
        notification.id,
        { ...test, idempotencyKey: sendKey.of(test) },
      );
      sendKey.settle();
      setSent(answer);
      setStatus(`Test sent to ${receiver}.`);
      onSent();
    } catch (error) {
      sendKey.settle(error);
      setFailure(sendFailure(error));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  const texts = sent === undefined ? {} : sentTexts(sent, notification);
  return (
    <Section
      aria-labelledby={`${id}-heading`}
      title={<span id={`${id}-heading`}>Send test</span>}
      description="Sends the input to one user, after you confirm."
    >
      <form className="grid min-w-0 gap-3" onSubmit={ask} noValidate>
        <label className="grid min-w-0 gap-1.5" htmlFor={`${id}-user`}>
          <span className="text-xs font-medium text-foreground">User ID</span>
          <input
            id={`${id}-user`}
            type="text"
            autoComplete="off"
            spellCheck={false}
            className={fieldControlClass}
            maxLength={MAX_USER_ID}
            value={userId}
            required
            aria-describedby={`${id}-user-help`}
            onChange={(event) => setUserId(event.target.value)}
          />
          <small id={`${id}-user-help`} className="text-[11px] leading-4 text-muted-foreground">
            The ID your application signs the user in with.
          </small>
        </label>
        {notification.locales.length > 1 ? (
          <LanguageSelect
            locales={notification.locales}
            value={locale}
            unset="The user's own"
            onChange={setChosen}
          />
        ) : null}
        {failure === "" ? null : (
          <p className="m-0 text-xs break-words text-danger" role="alert">
            {failure}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" isDisabled={busy || receiver === ""}>
            <Send aria-hidden="true" />
            Send test
          </Button>
          <span
            role="status"
            aria-live="polite"
            className="min-w-0 text-xs break-words text-muted-foreground"
          >
            {status}
          </span>
        </div>
      </form>
      {sent === undefined ? null : (
        <div className="mt-3 border-t border-border pt-3" data-testid="notification-sent">
          <DetailList
            items={[
              ...(texts.inbox === undefined ? [] : [{ label: "Inbox", value: texts.inbox }]),
              ...(texts.push === undefined ? [] : [{ label: "Push", value: texts.push }]),
              { label: "Notification ID", value: sent.id, mono: true, copy: sent.id },
            ]}
          />
        </div>
      )}
      <ConfirmationDialog
        open={asking}
        title="Send a test notification?"
        description={asking ? sendDescription(notification, receiver) : ""}
        confirmLabel="Send test"
        busy={busy}
        onConfirm={() => void confirm()}
        onCancel={() => {
          setAsking(false);
          setSent(undefined);
          setStatus("Test send canceled; nothing was sent.");
        }}
      />
    </Section>
  );
}

/** Why a broadcast has no test send, in place of the form. */
export function BroadcastSendNote() {
  return (
    <Section id="notification-broadcast" title="No test send">
      <div className="grid gap-2 text-[13px] leading-5 text-muted-foreground">
        <p className="m-0">
          This is a broadcast: the push provider picks who gets it, so a test would reach the whole
          audience. Its preview shows what it says.
        </p>
        <p className="m-0">
          To see it on a device, send it from a function to a group that holds only your own user.
        </p>
      </div>
    </Section>
  );
}

function sendFailure(error: unknown): string {
  if (mayHaveArrived(error))
    return "No answer came, so the test may have been sent. Sent again unchanged, it does not arrive twice.";
  if (ranOutOfTime(error))
    return "The send ran out of time, so the test may have been sent. Look in Activity before you send it again.";
  return `The test send was refused: ${notificationFailure(error)}`;
}
