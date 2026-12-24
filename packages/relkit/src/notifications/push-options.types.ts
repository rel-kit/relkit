/**
 * The push options of a notification, typed by the entry that sends it: the one its `connection`
 * names, else `default`, else the only one. What the entry's adapter lacks, and a field RelKit
 * sets, are typed as a sentence, so the type error says why. Without a selected entry, as before
 * an application has one, the options are open.
 */
import type { DefaultEntryKey } from "../contracts/provider-entries.types.js";
import type { PushAbilities } from "./provider.types.js";

// The registry this file reads, declared here as well: an emitted `.d.ts` drops a type-only import
// with no names, and the declarations merge with `push-entries.types.ts`.
declare global {
  namespace Relkit {
    /** Generated: each `providers.push` entry.
     * @experimental Notifications are Labs and can change in any release. */
    interface PushEntries {}
  }
}

type Entries = Relkit.PushEntries;
type EntryKey = Extract<keyof Entries, string>;

type SelectedKey<Connection extends string> = [Connection] extends [never]
  ? DefaultEntryKey<EntryKey>
  : Extract<Connection, EntryKey>;

type LabelOf<Key extends EntryKey> = Entries[Key] extends { readonly adapter: infer Adapter }
  ? `providers.push.${Key} (${Adapter & string})`
  : `providers.push.${Key}`;
type BehaviorOf<Entry> = Entry extends { readonly behavior: infer Behavior } ? Behavior : {};
type ExtrasOf<Entry> = Entry extends { readonly extras: infer Extras } ? Extras : never;

/** The fields the adapter keeps for RelKit, each typed as the sentence that says so. */
type OwnedFields<Key extends EntryKey> =
  BehaviorOf<Entries[Key]> extends { readonly ownedFields: readonly (infer Field extends string)[] }
    ? { readonly [Name in Field]?: `RelKit sets ${Name} of ${LabelOf<Key>}` }
    : {};

type FieldsOf<Key extends EntryKey> = Key extends EntryKey
  ? [ExtrasOf<Entries[Key]>] extends [never]
    ? `${LabelOf<Key>} does not support provider options`
    : ExtrasOf<Entries[Key]> & OwnedFields<Key>
  : never;

/** Fields of the push provider's own send request, in the provider's names and typed by the adapter
 * of the entry that sends the notification.
 * @example const fields: NotificationProviderFields = { thread_id: "ord_1042" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationProviderFields<Connection extends string = never> = [
  SelectedKey<Connection>,
] extends [never]
  ? Readonly<Record<string, unknown>>
  : FieldsOf<SelectedKey<Connection>>;

/** `true` when the entry's adapter declares an ability, else the sentence that says it does not. */
export type PushAbilityOf<Connection extends string, Ability extends keyof PushAbilities> = [
  SelectedKey<Connection>,
] extends [never]
  ? true
  : BehaviorOf<Entries[SelectedKey<Connection>]> extends { readonly [Name in Ability]: {} }
    ? true
    : `${LabelOf<SelectedKey<Connection>>} does not support ${Ability}`;

type AudienceOf<Key extends EntryKey> = Key extends EntryKey
  ? Entries[Key] extends { readonly audience: infer Audience }
    ? [Audience] extends [never]
      ? `${LabelOf<Key>} has no audiences of its own`
      : Audience
    : never
  : never;

/** Who a broadcast is sent to: a group, or an audience of the provider's own, typed by the adapter
 * of the entry that sends it. What the entry lacks is typed as the sentence that says so.
 * @example const audience: BroadcastAudience = { group: "staff" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type BroadcastAudience<Connection extends string = never> =
  | {
      readonly group: PushAbilityOf<Connection, "groups"> extends infer Sentence extends string
        ? Sentence
        : string;
      readonly provider?: never;
    }
  | {
      readonly provider: [SelectedKey<Connection>] extends [never]
        ? unknown
        : AudienceOf<SelectedKey<Connection>>;
      readonly group?: never;
    };

/** Refuses `broadcast: true` through an entry whose adapter declares no audiences. */
export type BroadcastCheck<Broadcast extends boolean, Connection extends string> = [
  Broadcast,
] extends [true]
  ? PushAbilityOf<Connection, "audiences"> extends infer Sentence extends string
    ? { readonly broadcast: { readonly [Message in Sentence]: never } }
    : unknown
  : unknown;
