/**
 * Which tests exercise each Core feature on each Tier 1 runtime. `scripts/maturity-coverage.ts` holds
 * the table (`scripts/maturity-coverage-table.ts`) against the maturity table, the files and the
 * workflows; `scripts/core-selection.ts` picks the suites of the features a pull request changes.
 *
 * A runtime feature is tested through an application built and served on the runtime, a provider by
 * its conformance suite on it, a tool by running under it, and a deploy target by its image or its
 * newcomer test for each runtime it offers.
 */

/** Tier 1 runtimes, as the workflow matrices name them. */
export const TIER_1 = ["bun", "node22", "node24"] as const;
export type Tier1Runtime = (typeof TIER_1)[number];

/** What a feature is, which decides what counts as a test of it. */
export type CoverageKind = "runtime" | "provider" | "tool" | "deploy";

/** Test files for one runtime, or why a deploy target does not offer the runtime. */
export type RuntimeTests = readonly string[] | { readonly notOffered: string };

/** Databases of the database module, as the D4 table of its capabilities names them. */
export const DATABASES = ["sqlite", "postgres", "mysql", "mongodb"] as const;
export type Database = (typeof DATABASES)[number];

/** Test files on one database, or why the database does not offer the feature. */
export type DatabaseTests = readonly string[] | { readonly notOffered: string };

/** Coverage of one Core feature. */
export interface FeatureCoverage {
  readonly kind: CoverageKind;
  readonly tests: Readonly<Record<Tier1Runtime, RuntimeTests>>;
  /** Path prefixes of the feature's own code and tests; a change below one selects the feature. */
  readonly paths: readonly string[];
  /**
   * For a feature promised per database: its tests on each database, each also a test of every
   * runtime, so the check names the database whose test is missing or not run.
   */
  readonly databases?: Readonly<Record<Database, DatabaseTests>>;
  /** Suites of `runtime-features.sh` that belong to the feature besides those that run its tests. */
  readonly suites?: readonly string[];
}
