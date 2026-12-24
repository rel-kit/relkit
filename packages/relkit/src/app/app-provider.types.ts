import type {
  NormalizedProviderProfiles,
  ProviderAdapter,
  ProviderRole,
  ProviderSourceInput,
} from "../provider/index.js";
import type { APP_PROVIDER_CAPABILITIES } from "./app-provider-capabilities.js";
import type { ProviderCategoryName } from "./app-provider-categories.types.js";

/** Provider capabilities the application's entries normalize into.
 * @example const capability: AppProviderCapability = "cache";
 */
export type AppProviderCapability = (typeof APP_PROVIDER_CAPABILITIES)[number];

/** Named entries of one `defineApp` key: the key of an entry is its name.
 * @example const cache: AppEntryMap = { default: redis() };
 */
export type AppEntryMap = Readonly<Record<string, AppEntry>>;

/** One entry: a connection, such as `redis()`. A `docker()` source is not an entry.
 * @example const entry: AppEntry = redis();
 */
export type AppEntry = ProviderAdapter;

/** What an entry key accepts while inferring: named entries, or one connection, which
 * {@link AppEntryCheck} turns into an error that shows the named form.
 * @example const cache: AppEntryInput = { default: redis() };
 */
export type AppEntryInput = AppEntryMap | ProviderSourceInput;

/** What `providers` accepts while inferring: entries grouped by category, the earlier flat map of
 * entries, or one connection. {@link ProvidersCheck} reports a wrong category or a mixed object.
 * @example const providers: ProvidersInput = { email: { transactional: resend() } };
 */
export type ProvidersInput = Readonly<Record<string, AppEntry | AppEntryMap>> | ProviderSourceInput;

/** The entries of one `defineApp` call, as it infers them; a key the call leaves out is
 * `undefined`.
 * @example type Entries = AppEntries<undefined, { default: RedisAdapter }>;
 */
export interface AppEntries<
  Database extends AppEntryInput | undefined = AppEntryInput | undefined,
  Cache extends AppEntryInput | undefined = AppEntryInput | undefined,
  Storage extends AppEntryInput | undefined = AppEntryInput | undefined,
  Providers extends ProvidersInput | undefined = ProvidersInput | undefined,
> {
  readonly database: Database;
  readonly cache: Cache;
  readonly storage: Storage;
  readonly providers: Providers;
}

/** The type an entry key gets when its value is one connection instead of named entries: its
 * one property is the message, so the error shows the form to write.
 * @example type Required = NamedEntriesRequired<"cache", "redis()">;
 */
export type NamedEntriesRequired<Store extends string, Example extends string> = {
  readonly [Message in `${Store} takes named entries: ${Store}: { default: ${Example} }`]: never;
};

/** Checks that an entry key holds named entries, not one connection.
 * @example type Check = AppEntryCheck<typeof cache, "cache", "redis()">;
 */
export type AppEntryCheck<Map, Store extends string, Example extends string> = Map extends {
  readonly kind: string;
}
  ? NamedEntriesRequired<Store, Example>
  : unknown;

type CategoryCapability = {
  readonly ai: "model";
  readonly jobs: "job";
  readonly email: "email";
  readonly push: "push";
};

type CategoryOfCapability<Capability> = {
  [Category in ProviderCategoryName]: CategoryCapability[Category] extends Capability
    ? Category
    : never;
}[ProviderCategoryName];

type IsEntry<Value> = Value extends { readonly kind: string } ? true : false;

type MixesForms<Map> = true extends { [Key in keyof Map]: IsEntry<Map[Key]> }[keyof Map]
  ? false extends { [Key in keyof Map]: IsEntry<Map[Key]> }[keyof Map]
    ? true
    : false
  : false;

type Message<Text extends string> = { readonly [Key in Text]: never };

type CategoryEntriesCheck<Category extends ProviderCategoryName, Entries> = {
  readonly [Key in keyof Entries]: CategoryCapability[Category] extends EntryRoles<Entries[Key]>
    ? unknown
    : Message<`providers.${Category} takes ${CategoryCapability[Category]} connections; this one goes in providers.${CategoryOfCapability<EntryRoles<Entries[Key]>> & string}`>;
};

/** Checks `providers`: named entries rather than one connection, each adapter in the category of
 * its capability, and one form per object. A failing part gets a property named by the message, so
 * the error sits on that entry or key.
 * @example type Check = ProvidersCheck<{ email: { main: InngestAdapter } }>;
 */
export type ProvidersCheck<Map> = Map extends { readonly kind: string }
  ? NamedEntriesRequired<"providers", "inngest()">
  : MixesForms<Map> extends true
    ? {
        readonly [Key in keyof Map]: IsEntry<Map[Key]> extends true
          ? Message<"providers uses one form: put every entry in its category, ai, jobs, email or push">
          : unknown;
      }
    : {
        readonly [Key in keyof Map]: IsEntry<Map[Key]> extends true
          ? unknown
          : Key extends ProviderCategoryName
            ? CategoryEntriesCheck<Key, Map[Key]>
            : Message<`${Key & string} is not a category of providers: use ai, jobs, email or push`>;
      };

type AdapterOf<Entry> = Entry extends ProviderSourceInput<infer Adapter> ? Adapter : never;

type RoleNames<Adapter> = Adapter extends { readonly roles?: readonly ProviderRole<infer Role>[] }
  ? string extends Role
    ? never
    : Role
  : never;

/** The capabilities one entry serves: its adapter's own and those of its roles.
 * @example type Roles = EntryRoles<RedisAdapter>; // "cache" | "realtime" | "agent-state"
 */
export type EntryRoles<Entry> =
  AdapterOf<Entry> extends ProviderAdapter
    ? AdapterOf<Entry>["capability"]["id"] | RoleNames<AdapterOf<Entry>>
    : never;

type NamesFor<Map, Capability extends string> = [Map] extends [undefined]
  ? never
  : Extract<
      {
        [Key in keyof NonNullable<Map>]: Capability extends EntryRoles<NonNullable<Map>[Key]>
          ? Key
          : never;
      }[keyof NonNullable<Map>],
      string
    >;

/** The entries of `providers` that can serve a kind of feature: flat entries by key, and the entries
 * of each category by their own key. */
type ProviderNames<Map, Capability extends string> =
  | NamesFor<Map, Capability>
  | ([Map] extends [undefined]
      ? never
      : {
          [Key in keyof NonNullable<Map>]: Key extends ProviderCategoryName
            ? IsEntry<NonNullable<Map>[Key]> extends true
              ? never
              : NamesFor<NonNullable<Map>[Key], Capability>
            : never;
        }[keyof NonNullable<Map>]);

/** The entry names that can serve each kind of feature, from the entries of an application.
 * @example type Names = ConnectionNamesOf<AppEntries<undefined, { default: RedisAdapter }>>;
 */
export type ConnectionNamesOf<Entries extends AppEntries> = {
  readonly bucket: NamesFor<Entries["storage"], "bucket">;
  readonly cache: NamesFor<Entries["cache"], "cache">;
  readonly realtime: NamesFor<Entries["cache"], "realtime">;
  readonly "agent-state": NamesFor<Entries["cache"], "agent-state">;
  readonly event: NamesFor<Entries["database"], "event">;
  readonly job: ProviderNames<Entries["providers"], "job"> | NamesFor<Entries["database"], "job">;
  readonly model: ProviderNames<Entries["providers"], "model">;
  readonly database: NamesFor<Entries["database"], "database">;
  readonly email: ProviderNames<Entries["providers"], "email">;
  readonly push: ProviderNames<Entries["providers"], "push">;
};

/** The entry names of an application per kind of feature, from the type of its descriptor. The
 * generated context registry uses it to type `connection` on features, and `model` and `state`
 * on agents. A kind without entries has no names.
 * @example interface ApplicationConnections extends ApplicationConnectionsOf<typeof app> {}
 */
export type ApplicationConnectionsOf<Application> = Application extends {
  readonly "~connections"?: infer Names;
}
  ? NonNullable<Names>
  : {};

/** The driver of each database entry of an application, from the type of its descriptor: the
 * adapter's ID, such as `postgres` or `mongo`. The generated registry uses it to leave a database on
 * a driver an imported service does not run on out of its option type (Labs).
 * @example interface DatabaseDrivers extends DatabaseDriversOf<typeof app> {}
 */
export type DatabaseDriversOf<Application> = Application extends {
  readonly "~entries"?: infer Entries;
}
  ? NonNullable<Entries> extends { readonly database?: infer Databases }
    ? {
        readonly [Name in keyof NonNullable<Databases>]: NonNullable<Databases>[Name] extends {
          readonly adapterId: infer Id extends string;
        }
          ? Id
          : string;
      }
    : {}
  : {};

/** Normalized provider profiles by capability, with each entry key as a profile name. */
export type NormalizedProviders = {
  readonly [Capability in AppProviderCapability]?: NormalizedProviderProfiles;
};

/** The profile a feature that names none uses, per capability, by the selection rule. */
export type NormalizedAppProviderDefaults = Readonly<
  Partial<Record<AppProviderCapability, string>>
>;
