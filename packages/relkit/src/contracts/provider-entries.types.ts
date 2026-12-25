/**
 * The `providers` map an application was defined with, read from the type of its descriptor. The
 * generated registry types the entries of one category from it.
 * @example type Providers = ProvidersOf<typeof app>;
 */
export type ProvidersOf<Application> = Application extends { readonly "~entries"?: infer Entries }
  ? NonNullable<Entries> extends { readonly providers: infer Providers }
    ? NonNullable<Providers>
    : never
  : never;

type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never;

/**
 * The entry a feature uses when it names none: `default`, else the only one, else never.
 * @example type Key = DefaultEntryKey<"default" | "marketing">; // "default"
 */
export type DefaultEntryKey<Keys extends string> = [Keys] extends [never]
  ? never
  : "default" extends Keys
    ? "default"
    : true extends IsUnion<Keys>
      ? never
      : Keys;
