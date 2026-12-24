import type { ProvidersOf } from "../contracts/provider-entries.types.js";
import type { PushBehavior } from "./provider.types.js";

declare global {
  namespace Relkit {
    /** Generated: each `providers.push` entry, with its adapter ID, what the adapter declares, the
     * fields of its provider's request and the audiences the provider has itself.
     * @experimental Notifications are Labs and can change in any release. */
    interface PushEntries {}
  }
}

/** What the generated registry carries for one push entry.
 * @example type Entry = PushEntry<"fcm", { readonly targets: "device"; readonly addresses: readonly ["token"] }>;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushEntry<
  Adapter extends string = string,
  Behavior extends PushBehavior = PushBehavior,
  Extras = unknown,
  Audience = unknown,
> {
  readonly adapter: Adapter;
  readonly behavior: Behavior;
  readonly extras: Extras;
  readonly audience: Audience;
}

type EntryOf<Adapter> = Adapter extends {
  readonly capability: { readonly id: "push" };
  readonly adapterId: infer Id extends string;
  readonly behavior: { readonly value: infer Behavior extends PushBehavior };
}
  ? PushEntry<
      Id,
      Behavior,
      Adapter extends { readonly "~pushExtras"?: infer Extras } ? NonNullable<Extras> : never,
      Adapter extends { readonly "~pushAudience"?: infer Audience } ? NonNullable<Audience> : never
    >
  : never;

type PushesOf<Entries> = {
  readonly [Key in keyof Entries as [EntryOf<Entries[Key]>] extends [never] ? never : Key]: EntryOf<
    Entries[Key]
  >;
};

// The `push` category of the category form; a flat entry keyed `push` is an adapter, not one.
type PushCategoryOf<Providers> = Providers extends { readonly push: infer Entries }
  ? Entries extends { readonly kind: string }
    ? {}
    : PushesOf<Entries>
  : {};

/** The push entries of an application, from the type of its descriptor, keyed by their names: those
 * under `providers.push`, or in the flat form each entry whose adapter serves push. The generated
 * registry uses it.
 * @example interface PushEntries extends PushEntriesOf<typeof app> {}
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushEntriesOf<Application> = [ProvidersOf<Application>] extends [never]
  ? {}
  : PushesOf<ProvidersOf<Application>> & PushCategoryOf<ProvidersOf<Application>>;
