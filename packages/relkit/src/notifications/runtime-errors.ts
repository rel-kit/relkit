/**
 * Coded errors `send` throws before it writes anything (design D6). A message names the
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

/**
 * `to` is not a user ID or a list of 1 to 500 of them.
 * @example new NotificationRecipientsError("orders.orderShipped", "501 users");
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationRecipientsError extends NotificationCodedError {
  override readonly name = "NotificationRecipientsError";
  readonly code = "RELKIT_NOTIFICATION_RECIPIENTS" as const;

  constructor(notification: string, found: string) {
    super(
      "RELKIT_NOTIFICATION_RECIPIENTS",
      `${notification} was sent to ${found}, so nothing was stored.`,
      `Give \`to\` a user ID, or a list of 1 to ${MAX_RECIPIENTS} user IDs.`,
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
 * `content` failed, or returned something the channel cannot show.
 * @example new NotificationContentError("orders.orderShipped", "inbox", "title: Expected text");
 * @experimental Notifications are Labs and can change in any release.
 */
export class NotificationContentError extends NotificationCodedError {
  override readonly name = "NotificationContentError";
  readonly code = "RELKIT_NOTIFICATION_CONTENT" as const;

  constructor(notification: string, channel: string, problem: string) {
    super(
      "RELKIT_NOTIFICATION_CONTENT",
      `The content of ${notification} for ${channel} cannot be sent, so nothing was stored. ${problem}.`,
      "Fix `content` in the notification's file.",
    );
  }
}
