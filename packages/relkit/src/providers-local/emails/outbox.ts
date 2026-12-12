/**
 * The local outbox: where `relkit dev` and `@relkit/testing` send every email. It implements every
 * operation of the email contract and sends nothing. A send is stored with its recipients,
 * subject, both body parts, attachments and status; a scheduled email stays `scheduled`, `update`
 * moves its time and `cancel` marks it `canceled`. The client holds it to the configured entry's
 * capabilities, so development shows the errors production would.
 */
import { EmailProviderError } from "../../emails/provider.js";
import type {
  EmailAttachment,
  EmailMessage,
  EmailOperationContext,
  EmailProvider,
  EmailStatus,
} from "../../emails/provider.types.js";
import { OUTBOX_PLACEHOLDER_SENDER } from "../../emails/client-message.js";
import { fileOutboxStore, memoryOutboxStore, OutboxRefusal } from "./outbox-store.js";
import type {
  LocalEmailOutbox,
  OutboxAttachment,
  OutboxEmail,
  OutboxStore,
} from "./outbox.types.js";

export type * from "./outbox.types.js";
export { OUTBOX_LIMIT, fileOutboxStore, memoryOutboxStore } from "./outbox-store.js";

/** Where a new outbox keeps its emails. */
export interface LocalEmailOutboxOptions {
  /** A directory such as `.relkit/state/emails`; omit it to keep the emails in memory. */
  readonly root?: string;
  /** A store of your own. */
  readonly store?: OutboxStore;
  /** The clock; the outbox stores ISO 8601 times. */
  readonly now?: () => Date;
}

/**
 * Creates a local outbox.
 * @param options - Where it keeps its emails.
 * @returns The outbox.
 * @example const outbox = createLocalEmailOutbox({ root: ".relkit/state/emails" });
 * @experimental Emails are Labs and can change in any release.
 */
export function createLocalEmailOutbox(options: LocalEmailOutboxOptions = {}): LocalEmailOutbox {
  const store =
    options.store ??
    (options.root === undefined ? memoryOutboxStore() : fileOutboxStore(options.root));
  const now = options.now ?? (() => new Date());
  const record = (
    email: string,
    entry: string | undefined,
    message: EmailMessage<unknown>,
  ): OutboxEmail =>
    Object.freeze({
      id: `outbox_${crypto.randomUUID()}`,
      email,
      entry: entry ?? null,
      from: message.from,
      senderNotSet: message.from === OUTBOX_PLACEHOLDER_SENDER,
      to: [...message.to],
      cc: [...message.cc],
      bcc: [...message.bcc],
      ...(message.replyTo === undefined ? {} : { replyTo: message.replyTo }),
      subject: message.subject,
      html: message.html,
      text: message.text,
      headers: { ...message.headers },
      tags: { ...message.tags },
      attachments: message.attachments.map(attachment),
      status: message.scheduledAt === undefined ? "sent" : "scheduled",
      ...(message.scheduledAt === undefined
        ? {}
        : { scheduledAt: message.scheduledAt.toISOString() }),
      ...(message.provider === undefined ? {} : { provider: message.provider }),
      ...(message.idempotencyKey === undefined ? {} : { idempotencyKey: message.idempotencyKey }),
      createdAt: now().toISOString(),
    });
  const persist = (
    email: string,
    entry: string | undefined,
    messages: readonly EmailMessage<unknown>[],
  ) =>
    store.update((emails) => {
      const next = [...emails];
      const ids = messages.map((message) => {
        const repeated =
          message.idempotencyKey === undefined
            ? undefined
            : next.find(
                (item) => item.email === email && item.idempotencyKey === message.idempotencyKey,
              );
        if (repeated !== undefined) return repeated.id;
        const stored = record(email, entry, message);
        next.push(stored);
        return stored.id;
      });
      return [next, ids] as const;
    });
  const change = (id: string, operation: "update" | "cancel", scheduledAt?: Date) =>
    refused(
      store.update((emails) => {
        const index = emails.findIndex((item) => item.id === id);
        const current = emails[index];
        if (current === undefined)
          throw new OutboxRefusal(`The local outbox has no email ${id}.`, 404);
        if (current.status !== "scheduled")
          throw new OutboxRefusal(
            `Email ${id} is ${current.status}, so it cannot ${operation}.`,
            409,
          );
        const next: OutboxEmail =
          operation === "cancel"
            ? { ...current, status: "canceled" }
            : { ...current, scheduledAt: (scheduledAt as Date).toISOString() };
        return [emails.map((item, at) => (at === index ? next : item)), { id }] as const;
      }),
    );
  return Object.freeze({
    provider: (email: string, entry?: string): EmailProvider<unknown> =>
      Object.freeze({
        send: async (message: EmailMessage<unknown>, context: EmailOperationContext) => {
          live(context);
          const [id] = await persist(email, entry, [message]);
          return { id: id as string };
        },
        sendBatch: async (
          messages: readonly EmailMessage<unknown>[],
          context: EmailOperationContext,
        ) => {
          live(context);
          return (await persist(email, entry, messages)).map((id) => ({ id }));
        },
        get: async (id: string, context: EmailOperationContext): Promise<EmailStatus> => {
          live(context);
          const found = (await store.read()).find((item) => item.id === id);
          if (found === undefined)
            throw new EmailProviderError(`The local outbox has no email ${id}.`, { status: 404 });
          return {
            id,
            status: found.status,
            ...(found.scheduledAt === undefined
              ? {}
              : { scheduledAt: new Date(found.scheduledAt) }),
            providerStatus: found.status,
          };
        },
        update: async (
          id: string,
          update: { readonly scheduledAt: Date },
          context: EmailOperationContext,
        ) => {
          live(context);
          return change(id, "update", update.scheduledAt);
        },
        cancel: async (id: string, context: EmailOperationContext) => {
          live(context);
          return change(id, "cancel");
        },
      }),
    sent: () => store.read(),
    clear: () => store.update(() => [[], undefined] as const),
  });
}

function live(context: EmailOperationContext): void {
  if (context.signal.aborted) throw context.signal.reason;
}

async function refused<A>(work: Promise<A>): Promise<A> {
  try {
    return await work;
  } catch (cause) {
    if (cause instanceof OutboxRefusal)
      throw new EmailProviderError(cause.message, { status: cause.status });
    throw cause;
  }
}

function attachment(file: EmailAttachment): OutboxAttachment {
  let binary = "";
  const bytes = file.bytes;
  for (let at = 0; at < bytes.length; at += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return Object.freeze({
    filename: file.filename,
    contentType: file.contentType,
    size: bytes.length,
    base64: btoa(binary),
  });
}
