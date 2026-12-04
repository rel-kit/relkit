import type {
  InfrastructureProviderSource,
  NormalizedProviderProfiles,
  ProviderAdapter,
  ProviderRole,
  ProviderSourceInput,
} from "../provider/index.js";
import type { APP_PROVIDER_CAPABILITIES } from "./app-provider-capabilities.js";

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
export type AppEntry = ProviderAdapter | InfrastructureProviderSource;

/** What an entry key accepts while inferring: named entries, or one connection, which
 * {@link AppEntryCheck} turns into an error that shows the named form.
 * @example const cache: AppEntryInput = { default: redis() };
 */
export type AppEntryInput = AppEntryMap | ProviderSourceInput;

/** The entries of one `defineApp` call, as it infers them; a key the call leaves out is
 * `undefined`.
 * @example type Entries = AppEntries<undefined, { default: RedisAdapter }>;
 */
export interface AppEntries<
  Database extends AppEntryInput | undefined = AppEntryInput | undefined,
  Cache extends AppEntryInput | undefined = AppEntryInput | undefined,
  Storage extends AppEntryInput | undefined = AppEntryInput | undefined,
  Providers extends AppEntryInput | undefined = AppEntryInput | undefined,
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

/** The entry names that can serve each kind of feature, from the entries of an application.
 * @example type Names = ConnectionNamesOf<AppEntries<undefined, { default: RedisAdapter }>>;
 */
export type ConnectionNamesOf<Entries extends AppEntries> = {
  readonly bucket: NamesFor<Entries["storage"], "bucket">;
  readonly cache: NamesFor<Entries["cache"], "cache">;
  readonly realtime: NamesFor<Entries["cache"], "realtime">;
  readonly "agent-state": NamesFor<Entries["cache"], "agent-state">;
  readonly event: NamesFor<Entries["database"], "event">;
  readonly job: NamesFor<Entries["providers"], "job"> | NamesFor<Entries["database"], "job">;
  readonly model: NamesFor<Entries["providers"], "model">;
  readonly database: NamesFor<Entries["database"], "database">;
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

/** Normalized provider profiles by capability, with each entry key as a profile name. */
export type NormalizedProviders = {
  readonly [Capability in AppProviderCapability]?: NormalizedProviderProfiles;
};

/** The profile a feature that names none uses, per capability, by the selection rule. */
export type NormalizedAppProviderDefaults = Readonly<
  Partial<Record<AppProviderCapability, string>>
>;
