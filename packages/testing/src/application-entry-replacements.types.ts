/** Types of the test replacements and fakes keyed as the application's configuration is. */

/**
 * Replacements by configuration key and entry name, as `defineApp` writes them: `storage.assets`,
 * `cache.requests`, and under `providers` the category, `providers.email.marketing`. An application
 * that keeps the flat `providers` map names its entry directly, `providers.email`.
 */
export interface TestReplacements {
  /** Replacements of `database` entries, by entry name; they serve the entry's events and jobs. */
  readonly database?: Readonly<Record<string, object>>;
  /** Replacements of `cache` entries, by entry name. */
  readonly cache?: Readonly<Record<string, object>>;
  /** Replacements of `storage` entries, by entry name. */
  readonly storage?: Readonly<Record<string, object>>;
  /** Replacements of `providers` entries: by category and entry, or by entry for the flat map. */
  readonly providers?: Readonly<Record<string, object>>;
}

/**
 * The fake or replacement each entry got, by configuration key and entry name, such as
 * `fakes.storage.assets` or `fakes.providers.email.transactional`. A flat `providers` entry is at
 * `fakes.providers.<entry>`.
 */
export interface TestEntryFakes {
  readonly database: Readonly<Record<string, object>>;
  readonly cache: Readonly<Record<string, object>>;
  readonly storage: Readonly<Record<string, object>>;
  readonly providers: Readonly<Record<string, Readonly<Record<string, object>>>>;
}

/** One entry a replacement or fake is addressed to. */
export interface TestEntryTarget {
  /** Where the entry is written, such as `providers.email.marketing`. */
  readonly path: string;
  /** The group of the descriptor's `entries` that holds it, such as `providers.email`. */
  readonly group: string;
  /** The entry's key, which names its profile for every capability it serves. */
  readonly key: string;
  /** The capabilities the entry serves. */
  readonly capabilities: readonly string[];
}

/**
 * `app.fakes` of a test application: the runtime's fake sources plus each entry's fake by
 * configuration key. `cache` and `providers` also keep their earlier keys (cache IDs, and the
 * capability-keyed replacements of the deprecated `providers` option); an entry's key wins.
 */
export type TestApplicationFakes = Omit<import("./fakes.types.js").TestFakes, "providers"> & {
  readonly database: TestEntryFakes["database"];
  readonly storage: TestEntryFakes["storage"];
  readonly providers: import("./provider-replacements.types.js").TestProviderReplacements &
    TestEntryFakes["providers"];
};
