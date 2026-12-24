/**
 * The client a handler sends a notification with (design D6). It checks who is told, validates the
 * input and writes the text; the notifications service then stores all of it, or nothing, through
 * its own `accept`, in the caller's transaction where there is one. The span names the notification,
 * its channels and what became of it, and never a user, the input or the text.
 */
import { frameworkTrace } from "../invocation/public-trace.js";
import { SchemaValidationError, validate } from "../schema/index.js";
import { renderNotification, type RenderedNotification } from "./client-content.js";
import type { NotificationReceipt, NotificationSendOptions } from "./client.types.js";
import type { NotificationDescriptorAny } from "./define-notification.types.js";
import {
  isTooLong,
  MAX_RECIPIENTS,
  NotificationRecipientsError,
  NotificationTooLongError,
} from "./runtime-errors.js";
import type { AcceptInput } from "./service/accept-input.js";
import { CHANNELS, usesChannel } from "./service/choices.js";

/** The notifications service, as the client reaches it. */
export interface NotificationTarget {
  /** The language of a send that names none. */
  readonly defaultLocale: string;
  /** Stores a send; one receipt per user, in the order given. */
  readonly accept: (input: AcceptInput) => Promise<readonly NotificationReceipt[]>;
}

/** The client before its input is typed by the registry. */
export interface NotificationClientAny {
  readonly send: (
    options: NotificationSendOptions<unknown>,
  ) => Promise<NotificationReceipt | readonly NotificationReceipt[]>;
}

/**
 * Creates the client of one notification.
 * @param name - Its name, `<service>.<word>`.
 * @param notification - The notification.
 * @param target - The notifications service.
 * @returns The client.
 */
export function createNotificationClient(
  name: string,
  notification: NotificationDescriptorAny,
  target: NotificationTarget,
): NotificationClientAny {
  const channels = CHANNELS.filter((channel) => usesChannel(notification, channel));
  const send = async (options: NotificationSendOptions<unknown>) => {
    const users = recipientsOf(name, notification, options.to);
    if (options.idempotencyKey !== undefined && isTooLong(options.idempotencyKey))
      throw new NotificationTooLongError(name, "idempotencyKey");
    const input = await validate(notification.input, options.input as never);
    if (input.issues !== undefined) throw new SchemaValidationError(input.issues);

    const locale = options.locale ?? target.defaultLocale;
    const rendered = channels.map((channel) =>
      renderNotification(name, notification, input.value, { locale, channel }),
    );
    const receipts = await target.accept({
      notification: name,
      users: [...users],
      // The row holds what the inbox shows; a push alone leaves its own text there.
      content: rendered[0] as RenderedNotification,
      ...(options.idempotencyKey === undefined ? {} : { idempotencyKey: options.idempotencyKey }),
    });
    frameworkTrace.setAttributes(outcomeOf(receipts));
    return typeof options.to === "string" ? receipts[0]! : receipts;
  };
  const attributes = {
    "relkit.notification.id": name,
    "relkit.notification.channels": channels.join(","),
  };
  return Object.freeze({
    send: (options: NotificationSendOptions<unknown>) =>
      frameworkTrace.span("relkit.notification.send", { kind: "producer", attributes }, () =>
        send(options),
      ),
  });
}

/** Who is told, each once. A user without an ID is refused: a broadcast is stored under none. */
function recipientsOf(
  notification: string,
  { broadcast }: NotificationDescriptorAny,
  to: unknown,
): readonly string[] {
  const refuse = (found: string) => new NotificationRecipientsError(notification, found);
  if (broadcast) throw refuse("a user although it is a broadcast");
  const listed: readonly unknown[] = Array.isArray(to) ? to : [to];
  if (listed.length === 0 || listed.length > MAX_RECIPIENTS) throw refuse(`${listed.length} users`);
  if (!listed.every((user): user is string => typeof user === "string" && user !== ""))
    throw refuse("a user without an ID");
  if (listed.some(isTooLong)) throw new NotificationTooLongError(notification, "to");
  return [...new Set(listed)];
}

function outcomeOf(receipts: readonly NotificationReceipt[]) {
  const count = (test: (receipt: NotificationReceipt) => boolean) => receipts.filter(test).length;
  return {
    "relkit.notification.recipients": receipts.length,
    "relkit.notification.duplicates": count((receipt) => receipt.duplicate),
    "relkit.notification.stored": count(({ channels }) => channels.inbox === "stored"),
  };
}
