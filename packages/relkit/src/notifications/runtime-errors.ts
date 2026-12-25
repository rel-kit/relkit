/**
 * Coded errors `send` throws before it writes anything (design D6 and D21). A message names the
 * notification and what is wrong, and never an ID or a word of the text: it can reach a log.
 */

/** The most users one `send` tells. */
export const MAX_RECIPIENTS = 500;

/** The most characters of a user's ID and of an idempotency key, which their columns hold. */
const MAX_ID_LENGTH = 255;

/**
 * Whether an ID is longer than its column.
 * @param id - A user's ID or an idempotency key.
 * @returns True when it has too many characters, counted as the databases count them.
 */
export function isTooLong(id: string): boolean {
  return id.length > MAX_ID_LENGTH && [...id].length > MAX_ID_LENGTH;
}

const docs = (code: string) =>
  `https://relkit.dev/docs/errors/${code.toLowerCase().replaceAll("_", "-")}`;

/** A coded error with the message, the next step and the docs link of `WRITING.md`. */
abstract class NotificationCodedError extends Error {
  abstract readonly code: string;

  protected constructor(code: string, happened: string, next: string) {
    super(`${code}: ${happened}\n  next: ${next}\n  docs: ${docs(code)}`);
  }
}

/** What the service answers in place of an error: the engine hides one that a function throws. */
export interface SendRefusal {
  readonly name: string;
  readonly code: string;
  readonly message: string;
}

/**
 * The answer for a send the service refuses.
 * @param cause - What planning the send threw.
 * @returns The refusal.
 * @throws The cause itself when it is no coded error of a send.
 */
export function refusalOf(cause: unknown): SendRefusal {
  if (!(cause instanceof NotificationCodedError)) throw cause;
  const { name, code, message } = cause;
  return { name, code, message };
}

/**
 * The error of a refusal, as the caller of `send` gets it.
 * @param refusal - What the service answered.
 * @returns The error, with the name, the code and the message it had.
 */
export function refusedError({ name, code, message }: SendRefusal): Error {
  return Object.assign(new Error(message), { name, code });
}

/**
 * `to` is not a user ID or a list of 1 to 500 of them, or for a broadcast not an audience its
 * entry can send to.
 * @example new NotificationRecipientsError("orders.orderShipped", "501 users");
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationRecipientsError extends NotificationCodedError {
  override readonly name = "NotificationRecipientsError";
  readonly code = "RELKIT_NOTIFICATION_RECIPIENTS" as const;

  constructor(notification: string, found: string, takes: "users" | "audience" = "users") {
    super(
      "RELKIT_NOTIFICATION_RECIPIENTS",
      `${notification} was sent to ${found}, so nothing was stored.`,
      takes === "users"
        ? `Give \`to\` a user ID, or a list of 1 to ${MAX_RECIPIENTS} user IDs.`
        : "Give `to` a group, `{ group }`, or an audience of the provider's own, `{ provider }`.",
    );
  }
}

/**
 * A user's ID in `to`, or the `idempotencyKey`, has more characters than its column holds.
 * @example new NotificationTooLongError("orders.orderShipped", "idempotencyKey");
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationTooLongError extends NotificationCodedError {
  override readonly name = "NotificationTooLongError";
  readonly code = "RELKIT_NOTIFICATION_TOO_LONG" as const;

  constructor(notification: string, field: "to" | "idempotencyKey") {
    super(
      "RELKIT_NOTIFICATION_TOO_LONG",
      `${notification} got ${field} with more than ${MAX_ID_LENGTH} characters, so nothing was stored.`,
      `Give \`${field}\` a value of at most ${MAX_ID_LENGTH} characters, such as the ID of a record.`,
    );
  }
}

/**
 * The group a broadcast is sent to has a name that a push provider cannot hold.
 * @example new NotificationGroupError("fleet.roadClosed", "a group's name has 1 to 100 characters");
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationGroupError extends NotificationCodedError {
  override readonly name = "NotificationGroupError";
  readonly code = "RELKIT_NOTIFICATION_GROUP" as const;

  constructor(notification: string, problem: string) {
    super(
      "RELKIT_NOTIFICATION_GROUP",
      `${notification} was not sent, and nothing was stored: ${problem}.`,
      "Give `group` the name you gave `addToGroup`.",
    );
  }
}

/**
 * `content`, or a push option that is a function of the input, failed or returned something the
 * channel cannot show.
 * @example new NotificationContentError("orders.orderShipped", "inbox", "title: Expected text");
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationContentError extends NotificationCodedError {
  override readonly name = "NotificationContentError";
  readonly code = "RELKIT_NOTIFICATION_CONTENT" as const;

  constructor(
    notification: string,
    channel: string,
    problem: string,
    option: "content" | "collapseKey" | "provider" = "content",
  ) {
    super(
      "RELKIT_NOTIFICATION_CONTENT",
      `The ${option} of ${notification} for ${channel} cannot be sent, so nothing was stored. ${problem}.`,
      `Fix \`${option}\` in the notification's file.`,
    );
  }
}

/**
 * `channels.push.provider` returned a field that says who gets the message, or that the adapter
 * sets itself. `relkit check` reports the same for a value.
 * @example new NotificationProviderOptionError("orders.orderShipped", "token", "default");
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationProviderOptionError extends NotificationCodedError {
  override readonly name = "NotificationProviderOptionError";
  readonly code = "RELKIT_NOTIFICATION_PROVIDER_OPTION" as const;

  constructor(notification: string, field: string, entry: string) {
    super(
      "RELKIT_NOTIFICATION_PROVIDER_OPTION",
      `${notification} writes ${field} in channels.push.provider, and RelKit sets that field of providers.push.${entry}, so nothing was stored.`,
      `Remove ${field} from \`provider\`. Say who gets the notification in \`to\` of \`send\`.`,
    );
  }
}

/**
 * A push has more bytes than a push service accepts.
 * @example new NotificationPayloadTooLargeError("orders.orderShipped", { locale: "en", bytes: 5_020, limit: 3_000 });
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationPayloadTooLargeError extends NotificationCodedError {
  override readonly name = "NotificationPayloadTooLargeError";
  readonly code = "RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE" as const;

  constructor(
    notification: string,
    {
      locale,
      bytes,
      limit,
    }: { readonly locale: string; readonly bytes: number; readonly limit: number },
  ) {
    super(
      "RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE",
      `The push of ${notification} in ${locale} has ${bytes} bytes and may have ${limit}, so nothing was stored.`,
      "Send IDs in `data` and let the client load the rest, or write less in `content` for the channel `push`.",
    );
  }
}
