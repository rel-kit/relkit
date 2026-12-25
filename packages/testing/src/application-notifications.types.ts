/** The shapes of `app.notifications` (Labs). */
import type { OutboxPush } from "relkit/providers-local";

/**
 * One push the application sent. `entry`, `device` and `ttlSeconds` say how it would leave.
 * @example const title = (push: TestSentPush) => push.title;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface TestSentPush extends Omit<OutboxPush, "audience"> {
  /** The audience of a broadcast, as `send` named it; null for a push to a user. */
  readonly to: OutboxPush["audience"];
}

/**
 * One notification in a user's inbox, as `listInbox` answers it.
 * @example const isUnread = (item: TestInboxItem) => item.readAt === null;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface TestInboxItem {
  readonly id: string;
  /** The notification's name, such as `orders.orderShipped`. */
  readonly notification: string;
  readonly title: string;
  readonly body: string | null;
  readonly url: string | null;
  readonly imageUrl: string | null;
  readonly data: Readonly<Record<string, string>> | null;
  /** ISO 8601 times. */
  readonly createdAt: string;
  readonly seenAt: string | null;
  readonly readAt: string | null;
  readonly archivedAt: string | null;
}

/**
 * The notifications of a test application.
 * @example const pushes = async (app: TestApplication) => app.notifications.sent();
 * @experimental Notifications are Labs and can change in any release.
 */
export interface TestNotifications {
  /** Sends every push that is due at the test clock's time, and makes the due calls about groups and
   * users. No worker runs in a test, so nothing leaves before this is called. */
  readonly deliver: () => Promise<void>;
  /** The newest 200 pushes that were sent, oldest first, also those a fake accepted. One that a fake
   * turned away is not here. */
  readonly sent: () => Promise<readonly TestSentPush[]>;
  /** The newest 100 notifications in the inbox of a user, newest first, without the archived ones. */
  readonly inbox: (userId: string) => Promise<readonly TestInboxItem[]>;
}
