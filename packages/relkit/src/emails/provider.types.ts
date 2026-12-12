/** A file attached to an email. A rendered PDF is one as it is.
 * @example const file: EmailAttachment = { filename: "invoice.pdf", bytes, contentType: "application/pdf" };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailAttachment {
  readonly filename: string;
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

/** A rendered email, ready for a provider: RelKit has validated the input, rendered both parts
 * and resolved the sender. `Extras` is the adapter's own options, passed untouched.
 * @example const message: EmailMessage = { from, to: ["ada@example.com"], cc: [], bcc: [], subject, html, text, headers: {}, tags: {}, attachments: [] };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailMessage<Extras = never> {
  readonly from: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly replyTo?: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly tags: Readonly<Record<string, string>>;
  readonly attachments: readonly EmailAttachment[];
  readonly idempotencyKey?: string;
  readonly scheduledAt?: Date;
  readonly provider?: Extras;
}

/** What an adapter's call gets beside its arguments.
 * @example const context: EmailOperationContext = { signal: AbortSignal.timeout(30_000), entry: "email" };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailOperationContext {
  /** Aborts the provider request; RelKit aborts it when the call times out. */
  readonly signal: AbortSignal;
  /** The key of the `providers` entry, such as `email`. */
  readonly entry: string;
}

/** The delivery states `get` reports. An adapter maps its provider's values to them and keeps the
 * provider's own word in `providerStatus`.
 * @example const state: EmailDeliveryState = "delivered";
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailDeliveryState =
  | "scheduled"
  | "queued"
  | "sent"
  | "delivered"
  | "bounced"
  | "complained"
  | "canceled"
  | "failed"
  | "unknown";

/** The status of a sent email.
 * @example const status: EmailStatus = { id: "em_1", status: "sent", providerStatus: "sent" };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailStatus {
  readonly id: string;
  readonly status: EmailDeliveryState;
  readonly scheduledAt?: Date;
  readonly providerStatus: string;
}

/** The result of one item of a batch, in the order given: its id, or the provider's error.
 * @example const result: EmailBatchResult = { id: "em_1" };
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailBatchResult =
  | { readonly id: string }
  | { readonly error: { readonly message: string; readonly status?: number } };

/** What an email adapter can do beyond `send`, declared as data with literal types. Each
 * capability switches on one operation or option of the client.
 * @example const capabilities = { cancel: true, batch: { max: 100, attachments: false, schedule: false } } as const satisfies EmailCapabilities;
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailCapabilities = {
  /** `scheduledAt` on `send`. */
  readonly schedule?: true;
  /** `update(id, { scheduledAt })`. */
  readonly update?: true;
  /** `cancel(id)`. */
  readonly cancel?: true;
  /** `get(id)`. */
  readonly status?: true;
  /** `idempotencyKey` on `send`, which the provider deduplicates on. */
  readonly idempotency?: true;
  /** `sendBatch(list)`: the most messages per call, and whether an item may carry attachments or
   * `scheduledAt`. */
  readonly batch?: {
    readonly max: number;
    readonly attachments: boolean;
    readonly schedule: boolean;
  };
};

/** What every email adapter implements. Only `send` is required; each optional operation needs
 * its capability.
 * @example const provider: EmailProvider = { send: async (message) => ({ id: "em_1" }) };
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailProvider<Extras = never> {
  send(
    message: EmailMessage<Extras>,
    context: EmailOperationContext,
  ): Promise<{ readonly id: string }>;
  sendBatch?(
    messages: readonly EmailMessage<Extras>[],
    context: EmailOperationContext,
  ): Promise<readonly EmailBatchResult[]>;
  get?(id: string, context: EmailOperationContext): Promise<EmailStatus>;
  update?(
    id: string,
    change: { readonly scheduledAt: Date },
    context: EmailOperationContext,
  ): Promise<{ readonly id: string }>;
  cancel?(id: string, context: EmailOperationContext): Promise<{ readonly id: string }>;
}
