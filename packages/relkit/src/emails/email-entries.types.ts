import type { EmailCapabilities } from "./provider.types.js";

declare global {
  namespace Relkit {
    /** Generated: each `providers` entry that serves email, with its adapter id, the capabilities
     * the adapter declares and the type of its own `send` options.
     * @experimental Emails are Labs and can change in any release. */
    interface EmailEntries {}
  }
}

/** What the generated registry carries for one email entry.
 * @example type Entry = EmailEntry<"resend", { readonly cancel: true }, never>;
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailEntry<
  Adapter extends string = string,
  Capabilities extends EmailCapabilities = EmailCapabilities,
  Extras = unknown,
> {
  readonly adapter: Adapter;
  readonly capabilities: Capabilities;
  readonly extras: Extras;
}

type EntryOf<Adapter> = Adapter extends {
  readonly capability: { readonly id: "email" };
  readonly adapterId: infer Id extends string;
  readonly behavior: { readonly value: infer Value };
}
  ? EmailEntry<
      Id,
      Value extends { readonly capabilities: infer Capabilities extends EmailCapabilities }
        ? Capabilities
        : {},
      Adapter extends { readonly "~emailExtras"?: infer Extras } ? NonNullable<Extras> : never
    >
  : never;

type ProvidersOf<Application> = Application extends { readonly "~entries"?: infer Entries }
  ? NonNullable<Entries> extends { readonly providers: infer Providers }
    ? NonNullable<Providers>
    : never
  : never;

type EmailsOf<Entries> = {
  readonly [Key in keyof Entries as [EntryOf<Entries[Key]>] extends [never] ? never : Key]: EntryOf<
    Entries[Key]
  >;
};

// The `email` category of the category form; a flat entry keyed `email` is an adapter, not one.
type EmailCategoryOf<Providers> = Providers extends { readonly email: infer Entries }
  ? Entries extends { readonly kind: string }
    ? {}
    : EmailsOf<Entries>
  : {};

/** The email entries of an application, from the type of its descriptor: each `providers` entry
 * whose adapter serves email, keyed by its name, in the flat form or under `providers.email`. The
 * generated registry uses it.
 * @example interface EmailEntries extends EmailEntriesOf<typeof app> {}
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailEntriesOf<Application> = [ProvidersOf<Application>] extends [never]
  ? {}
  : EmailsOf<ProvidersOf<Application>> & EmailCategoryOf<ProvidersOf<Application>>;
