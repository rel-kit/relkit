import type { EmailProvider } from "../../emails/provider.types.js";

/** The state of an email in the local outbox: it never delivers, so a send stays `sent`.
 * @example const status: OutboxEmailStatus = "scheduled";
 * @experimental Emails are Labs and can change in any release.
 */
export type OutboxEmailStatus = "sent" | "scheduled" | "canceled";

/** A file attached to an email in the outbox, with its bytes as Base64.
 * @example const file: OutboxAttachment = { filename: "invoice.pdf", contentType: "application/pdf", size: 3, base64: "JVBE" };
 * @experimental Emails are Labs and can change in any release.
 */
export interface OutboxAttachment {
  readonly filename: string;
  readonly contentType: string;
  readonly size: number;
  readonly base64: string;
}

/** One email the local outbox stored.
 * @example const record: OutboxEmail = (await outbox.sent())[0];
 * @experimental Emails are Labs and can change in any release.
 */
export interface OutboxEmail {
  /** The outbox's id, which `send` returned. */
  readonly id: string;
  /** The email descriptor's id, such as `orders.receipt`. */
  readonly email: string;
  /** The entry the outbox stood in for, or null with no email entry. */
  readonly entry: string | null;
  readonly from: string;
  /** True when no sender resolved and `from` is the placeholder. */
  readonly senderNotSet: boolean;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly replyTo?: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly tags: Readonly<Record<string, string>>;
  readonly attachments: readonly OutboxAttachment[];
  readonly status: OutboxEmailStatus;
  /** ISO 8601 time of a scheduled email. */
  readonly scheduledAt?: string;
  /** The adapter's own options the send carried. */
  readonly provider?: unknown;
  readonly idempotencyKey?: string;
  /** ISO 8601 time the outbox stored the email. */
  readonly createdAt: string;
}

/** Where the outbox keeps its emails.
 * @example const store: OutboxStore = memoryOutboxStore();
 * @experimental Emails are Labs and can change in any release.
 */
export interface OutboxStore {
  read(): Promise<readonly OutboxEmail[]>;
  update<A>(
    change: (emails: readonly OutboxEmail[]) => readonly [readonly OutboxEmail[], A],
  ): Promise<A>;
}

/** The local outbox: a provider per email, and what it stored.
 * @example const outbox = createLocalEmailOutbox(); await outbox.sent();
 * @experimental Emails are Labs and can change in any release.
 */
export interface LocalEmailOutbox {
  /** The provider that stores the emails of one descriptor, standing in for `entry`. */
  provider(email: string, entry?: string): EmailProvider<unknown>;
  /** Every stored email, in send order. */
  sent(): Promise<readonly OutboxEmail[]>;
  /** Removes every stored email. */
  clear(): Promise<void>;
}
