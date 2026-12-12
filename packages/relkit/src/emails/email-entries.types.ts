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

/** The email entries of an application, from the type of its descriptor: each `providers` entry
 * whose adapter serves email, keyed by its name. The generated registry uses it.
 * @example interface EmailEntries extends EmailEntriesOf<typeof app> {}
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailEntriesOf<Application> = [ProvidersOf<Application>] extends [never]
  ? {}
  : {
      readonly [
        Key in keyof ProvidersOf<Application> as [EntryOf<ProvidersOf<Application>[Key]>] extends [
          never,
        ]
          ? never
          : Key
      ]: EntryOf<ProvidersOf<Application>[Key]>;
    };
