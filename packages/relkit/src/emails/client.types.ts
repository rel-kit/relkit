import type {
  EmailAttachment,
  EmailBatchResult,
  EmailCapabilities,
  EmailProvider,
  EmailStatus,
} from "./provider.types.js";

/** One address or a list of addresses.
 * @example const to: EmailRecipients = ["ada@example.com", "grace@example.com"];
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailRecipients = string | readonly string[];

/** What `render` returns: the subject and both body parts.
 * @example const { subject, html, text } = await context.emails.orderReceipt.render(input);
 * @experimental Emails are Labs and can change in any release.
 */
export interface RenderedEmail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

/** The options of `send` that every adapter takes.
 * @example const options: EmailSendBase<{ orderId: string }> = { to: "ada@example.com", input: { orderId: "ord_1" } };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailSendBase<Input> {
  /** The recipients. */
  readonly to: EmailRecipients;
  /** The input of the email, validated against its schema before anything renders. */
  readonly input: Input;
  /** Files to attach; a rendered PDF is one as it is. */
  readonly attachments?: readonly EmailAttachment[];
  /** Copy recipients. */
  readonly cc?: EmailRecipients;
  /** Blind copy recipients. */
  readonly bcc?: EmailRecipients;
  /** The sender for this call; it wins over the descriptor, the adapter and `EMAIL_FROM`. */
  readonly from?: string;
  /** The reply address for this call. */
  readonly replyTo?: string;
  /** Message headers, such as `List-Unsubscribe`. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Tags for the provider's analytics; each adapter maps them to its own field. */
  readonly tags?: Readonly<Record<string, string>>;
}

/** The options of `send` with every optional field, as the runtime reads them.
 * @example const options: EmailSendOptionsAny = { to: "ada@example.com", input, scheduledAt: "2027-01-01T09:00:00Z" };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailSendOptionsAny extends EmailSendBase<unknown> {
  /** Deduplicates repeated sends; needs the adapter's `idempotency`. */
  readonly idempotencyKey?: string;
  /** Sends later; needs the adapter's `schedule`. A `Date` or an ISO 8601 string. */
  readonly scheduledAt?: Date | string;
  /** The adapter's own options, passed to it unchanged. */
  readonly provider?: unknown;
}

/** The client of an email as the runtime implements it; handlers see `EmailClientFor`.
 * @example const client: EmailClientAny = createEmailClient(descriptor, binding);
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailClientAny {
  render(input: unknown): Promise<RenderedEmail>;
  send(options: EmailSendOptionsAny): Promise<{ readonly id: string }>;
  sendBatch(items: readonly EmailSendOptionsAny[]): Promise<readonly EmailBatchResult[]>;
  get(id: string): Promise<EmailStatus>;
  update(
    id: string,
    change: { readonly scheduledAt: Date | string },
  ): Promise<{ readonly id: string }>;
  cancel(id: string): Promise<{ readonly id: string }>;
}

/** A template module: its default export is the component.
 * @example const loader: EmailTemplateLoader = () => import("./order-receipt.js");
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailTemplateLoader = () => Promise<{ readonly default: unknown }>;

/**
 * What the server binds to one email: the entry it sends through, what that entry's adapter
 * declares, the provider that receives the message (the adapter's runtime or the local outbox)
 * and the loader of its template.
 * @example const binding: EmailBinding = { adapter: "local-outbox", capabilities: "all", provider: outbox, outbox: true, loadTemplate };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailBinding {
  /** The key of the `providers` entry, or undefined when no email entry exists. */
  readonly entry?: string;
  /** The adapter id of the entry, such as `resend`, or `local-outbox` with no entry. */
  readonly adapter: string;
  /** What the adapter declares; `all` for the local outbox with no entry. */
  readonly capabilities: EmailCapabilities | "all";
  /** The provider that receives the rendered message. */
  readonly provider: EmailProvider<unknown>;
  /** True when the provider is the local outbox: a send with no sender is stored, not refused. */
  readonly outbox: boolean;
  /** The template of the email. */
  readonly loadTemplate: EmailTemplateLoader;
  /** The adapter's `from` option. */
  readonly adapterFrom?: string;
  /** The value of `EMAIL_FROM`, which RelKit reads and no adapter does. */
  readonly emailFrom?: string;
  /** How long a provider call may take, in milliseconds; 30 seconds by default. */
  readonly timeoutMs?: number;
  /** Prints one line, such as the outbox's line about a missing sender. */
  readonly notice?: (line: string) => void;
}
