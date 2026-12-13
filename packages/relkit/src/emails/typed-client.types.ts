/**
 * The type of `context.emails.<name>`, read from the generated registry with plain `tsc`. The
 * email selects its entry by the one rule (its `connection`, else `default`, else the only email
 * entry), and the client has what that entry's adapter declares. An operation or option the
 * adapter lacks stays on the client, typed as a sentence that names the entry, the adapter and the
 * capability, so the type error says why. With no email entry the local outbox serves, and the
 * client has everything. The types are the same for development and production.
 */
import type { InferInput, StandardSchemaV1 } from "../schema/index.js";
import type { EmailSendBase, RenderedEmail } from "./client.types.js";
import type { EmailBatchResult, EmailStatus } from "./provider.types.js";

// The registry this file reads, declared here as well: an emitted `.d.ts` drops a type-only import
// with no names, and the declarations merge with `email-entries.types.ts`.
declare global {
  namespace Relkit {
    /** Generated: each `providers` entry that serves email.
     * @experimental Emails are Labs and can change in any release. */
    interface EmailEntries {}
  }
}

type Entries = Relkit.EmailEntries;
type EntryKey = Extract<keyof Entries, string>;
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never;

/** The entry an email selects when it names none. */
type DefaultKey = [EntryKey] extends [never]
  ? never
  : "default" extends EntryKey
    ? "default"
    : true extends IsUnion<EntryKey>
      ? never
      : EntryKey;

/** The key of the entry a descriptor selects, or never for the local outbox with no entry. */
type SelectedKey<Descriptor> = Descriptor extends { readonly profile?: infer Named }
  ? [NonNullable<Named>] extends [never]
    ? DefaultKey
    : string extends NonNullable<Named>
      ? DefaultKey
      : Extract<NonNullable<Named>, EntryKey>
  : DefaultKey;

type InputOf<Descriptor> = Descriptor extends { readonly input: infer Schema }
  ? Schema extends StandardSchemaV1
    ? InferInput<Schema>
    : never
  : never;

type Capabilities<Entry> = Entry extends { readonly capabilities: infer Declared } ? Declared : {};
type AdapterOf<Entry> = Entry extends { readonly adapter: infer Adapter extends string }
  ? Adapter
  : string;
type ExtrasOf<Entry> = Entry extends { readonly extras: infer Extras } ? Extras : never;
type Lacks<
  Key extends string,
  Entry,
  What extends string,
> = `providers.${Key} (${AdapterOf<Entry>}) does not support ${What}`;

type ScheduleOption<Key extends string, Entry> =
  Capabilities<Entry> extends { readonly schedule: true }
    ? { readonly scheduledAt?: Date | string }
    : { readonly scheduledAt?: Lacks<Key, Entry, "scheduledAt"> };
type IdempotencyOption<Key extends string, Entry> =
  Capabilities<Entry> extends { readonly idempotency: true }
    ? { readonly idempotencyKey?: string }
    : { readonly idempotencyKey?: Lacks<Key, Entry, "idempotencyKey"> };
type ProviderOption<Key extends string, Entry> = [ExtrasOf<Entry>] extends [never]
  ? { readonly provider?: Lacks<Key, Entry, "provider options"> }
  : { readonly provider?: ExtrasOf<Entry> };

/** The options of `send` through one entry. */
type SendOptions<Input, Key extends string, Entry> = EmailSendBase<Input> &
  ScheduleOption<Key, Entry> &
  IdempotencyOption<Key, Entry> &
  ProviderOption<Key, Entry>;

type Batch<Entry> =
  Capabilities<Entry> extends {
    readonly batch: { readonly attachments: infer Attachments; readonly schedule: infer Schedule };
  }
    ? { readonly attachments: Attachments; readonly schedule: Schedule }
    : never;

/** One item of `sendBatch`: the options of `send`, less what the adapter's batch does not take. */
type BatchItem<Input, Key extends string, Entry> = Omit<
  SendOptions<Input, Key, Entry>,
  "attachments" | "scheduledAt"
> &
  (Batch<Entry>["attachments"] extends true
    ? Pick<EmailSendBase<Input>, "attachments">
    : { readonly attachments?: Lacks<Key, Entry, "attachments in sendBatch"> }) &
  (Batch<Entry>["schedule"] extends true
    ? ScheduleOption<Key, Entry>
    : { readonly scheduledAt?: Lacks<Key, Entry, "scheduledAt in sendBatch"> });

type Operation<
  Declared,
  Key extends string,
  Entry,
  Name extends string,
  Method,
> = Declared extends true ? Method : { readonly [Message in Lacks<Key, Entry, Name>]: never };

/** The client of an email sent through one entry. */
type EntryClient<Input, Key extends string, Entry> = {
  /** Renders the email without sending or storing it. */
  render(input: Input): Promise<RenderedEmail>;
  /** Validates, renders and sends the email; returns the adapter's id. */
  send(options: SendOptions<Input, Key, Entry>): Promise<{ readonly id: string }>;
  /** Sends several emails in one provider call; one result per item, in order. */
  readonly sendBatch: Operation<
    Capabilities<Entry> extends { readonly batch: object } ? true : false,
    Key,
    Entry,
    "sendBatch",
    (items: readonly BatchItem<Input, Key, Entry>[]) => Promise<readonly EmailBatchResult[]>
  >;
  /** Reads the status of a sent email. */
  readonly get: Operation<
    Capabilities<Entry> extends { readonly status: true } ? true : false,
    Key,
    Entry,
    "get",
    (id: string) => Promise<EmailStatus>
  >;
  /** Moves a scheduled email to a new time. */
  readonly update: Operation<
    Capabilities<Entry> extends { readonly update: true } ? true : false,
    Key,
    Entry,
    "update",
    (
      id: string,
      change: { readonly scheduledAt: Date | string },
    ) => Promise<{ readonly id: string }>
  >;
  /** Stops a scheduled email. */
  readonly cancel: Operation<
    Capabilities<Entry> extends { readonly cancel: true } ? true : false,
    Key,
    Entry,
    "cancel",
    (id: string) => Promise<{ readonly id: string }>
  >;
};

/** The client of an email with no email entry: the local outbox serves every operation. */
type OutboxClient<Input> = {
  render(input: Input): Promise<RenderedEmail>;
  send(
    options: EmailSendBase<Input> & {
      readonly scheduledAt?: Date | string;
      readonly idempotencyKey?: string;
      readonly provider?: unknown;
    },
  ): Promise<{ readonly id: string }>;
  sendBatch(
    items: readonly (EmailSendBase<Input> & {
      readonly scheduledAt?: Date | string;
      readonly idempotencyKey?: string;
      readonly provider?: unknown;
    })[],
  ): Promise<readonly EmailBatchResult[]>;
  get(id: string): Promise<EmailStatus>;
  update(
    id: string,
    change: { readonly scheduledAt: Date | string },
  ): Promise<{ readonly id: string }>;
  cancel(id: string): Promise<{ readonly id: string }>;
};

/** The client of an email descriptor, typed by the entry it selects.
 * @example const client: EmailClientFor<typeof orderReceipt> = context.emails.orderReceipt;
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailClientFor<Descriptor> = [SelectedKey<Descriptor>] extends [never]
  ? OutboxClient<InputOf<Descriptor>>
  : SelectedKey<Descriptor> extends infer Key extends EntryKey
    ? EntryClient<InputOf<Descriptor>, Key, Entries[Key]>
    : OutboxClient<InputOf<Descriptor>>;

/** Named email clients projected from `dependencies.emails`.
 * @example const emails: EmailClients<typeof dependencies.emails> = context.emails;
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailClients<M> = {
  readonly [Name in keyof NonNullable<M> & string]: EmailClientFor<NonNullable<M>[Name]>;
};
