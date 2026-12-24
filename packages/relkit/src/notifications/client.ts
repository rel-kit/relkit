/**
 * The client a handler sends a notification with (design D6). It checks who is told, validates the
 * input and writes the text; the notifications service then stores all of it, or nothing, through
 * its own `accept`, in the caller's transaction where there is one. The span names the notification,
 * its channels and what became of it, and never a user, the input or the text.
 */
import { frameworkTrace } from "../invocation/public-trace.js";
import { SchemaValidationError, validate } from "../schema/index.js";
import { renderNotification } from "./client-content.js";
import type {
  BroadcastSendOptions,
  CancelClient,
  CancelReceipt,
  NotificationReceipt,
  NotificationSendOptions,
} from "./client.types.js";
import type { NotificationDescriptorAny } from "./define-notification.types.js";
import { receiversOf } from "./client-receivers.js";
import {
  isTooLong,
  NotificationTooLongError,
  refusedError,
  type SendRefusal,
} from "./runtime-errors.js";
import type { AcceptInput } from "./service/accept-input.js";
import { CHANNELS, usesChannel } from "./service/choices.js";

/** The notifications service, as the client reaches it. */
export interface NotificationTarget {
  /** The language of a send that names none. */
  readonly defaultLocale: string;
  /** Stores a send: one receipt per user in the order given, or one for an audience, or why it
   * stored nothing. */
  readonly accept: (
    input: AcceptInput,
  ) => Promise<readonly NotificationReceipt[] | { readonly refused: SendRefusal }>;
  /** Takes a notification back. */
  readonly cancel: (input: {
    readonly notification: string;
    readonly id: string;
  }) => Promise<CancelReceipt>;
}

type SendOptions = NotificationSendOptions<unknown> | BroadcastSendOptions<unknown, unknown>;

/** The client before its input is typed by the registry. */
export interface NotificationClientAny extends CancelClient {
  readonly send: (
    options: SendOptions,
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
  const send = async (options: SendOptions) => {
    const receivers = receiversOf(name, notification, options.to);
    if (options.idempotencyKey !== undefined && isTooLong(options.idempotencyKey))
      throw new NotificationTooLongError(name, "idempotencyKey");
    const input = await validate(notification.input, options.input as never);
    if (input.issues !== undefined) throw new SchemaValidationError(input.issues);

    const locale = options.locale ?? target.defaultLocale;
    const texts = Object.fromEntries(
      channels.map((channel) => [
        channel,
        renderNotification(name, notification, input.value, { locale, channel }),
      ]),
    );
    const answer = await target.accept({
      notification: name,
      ...receivers,
      input: input.value,
      texts,
      ...(options.locale === undefined ? {} : { locale: options.locale }),
      ...(options.idempotencyKey === undefined ? {} : { idempotencyKey: options.idempotencyKey }),
    });
    if ("refused" in answer) throw refusedError(answer.refused);
    frameworkTrace.setAttributes(outcomeOf(answer));
    return Array.isArray(options.to) ? answer : answer[0]!;
  };
  const attributes = {
    "relkit.notification.id": name,
    "relkit.notification.channels": channels.join(","),
  };
  const cancel = async (id: string) => {
    if (typeof id !== "string") throw new TypeError("cancel takes the id of a receipt.");
    const receipt = await target.cancel({ notification: name, id });
    const { stopped, recalling, sent } = receipt.push;
    frameworkTrace.setAttributes({
      "relkit.notification.stopped": stopped,
      "relkit.notification.recalling": recalling,
      "relkit.notification.sent": sent,
    });
    return receipt;
  };
  return Object.freeze({
    send: (options: SendOptions) =>
      frameworkTrace.span("relkit.notification.send", { kind: "producer", attributes }, () =>
        send(options),
      ),
    cancel: (id: string) =>
      frameworkTrace.span("relkit.notification.cancel", { kind: "producer", attributes }, () =>
        cancel(id),
      ),
  });
}

function outcomeOf(receipts: readonly NotificationReceipt[]) {
  const count = (test: (receipt: NotificationReceipt) => boolean) => receipts.filter(test).length;
  return {
    "relkit.notification.recipients": receipts.length,
    "relkit.notification.duplicates": count((receipt) => receipt.duplicate),
    "relkit.notification.stored": count(({ channels }) => channels.inbox === "stored"),
  };
}
