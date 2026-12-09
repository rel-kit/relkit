/**
 * Fails when a Core feature has no test for a Tier 1 runtime, when a listed file does not exist, or
 * when no nightly workflow runs it on that runtime; a row promised per database also fails, naming
 * the database, when one of its databases has no test. The table is `maturity-coverage-table.ts`.
 *
 *   bun scripts/maturity-coverage.ts
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CORE_COVERAGE, LABS_COVERAGE } from "./maturity-coverage-table.js";
import {
  DATABASES,
  TIER_1,
  type Database,
  type FeatureCoverage,
} from "./maturity-coverage.types.js";
import { MATURITY_FEATURES, type MaturityFeature } from "./maturity-features.js";
import { runsFile, runtimeJobs } from "./maturity-workflows.js";

/** The table and what it is held against; a test passes fixtures. */
export interface CoverageInput {
  readonly root: string;
  readonly features?: readonly Pick<MaturityFeature, "name" | "tier">[];
  readonly coverage?: Readonly<Record<string, FeatureCoverage>>;
  /** Rows of Labs features moving to Core; the repository's when `coverage` is left out too. */
  readonly labs?: Readonly<Record<string, FeatureCoverage>>;
}

/** Totals of the table, for the report. */
export interface CoverageTotals {
  readonly features: number;
  readonly tested: Readonly<Record<string, number>>;
  readonly notOffered: Readonly<Record<string, number>>;
}

/**
 * Compares the coverage table with the maturity table, the files and the workflows. A row of a
 * Labs feature is optional, but held to the same rules when it is there.
 * @param input - Repository root, and the tables to check.
 * @returns One message per problem; empty when every Core feature is covered.
 */
export function coverageProblems(input: CoverageInput): string[] {
  const { root, features = MATURITY_FEATURES, coverage = CORE_COVERAGE } = input;
  const labs = input.labs ?? (input.coverage === undefined ? LABS_COVERAGE : {});
  const problems: string[] = [];
  const tiers = new Map(features.map(({ name, tier }) => [name, tier]));
  for (const name of Object.keys(coverage))
    if (tiers.get(name) !== "core")
      problems.push(`${name} is in the coverage table but is not Core`);
  for (const name of Object.keys(labs))
    if (tiers.get(name) !== "labs")
      problems.push(`${name} is in the Labs coverage table but is not Labs`);
  const jobs = runtimeJobs(root).filter(({ nightly }) => nightly);
  const missing = new Set<string>();
  const rows = [
    ...features
      .filter(({ tier }) => tier === "core")
      .map(({ name }) => [name, coverage[name]] as const),
    ...Object.entries(labs),
  ];
  for (const [name, row] of rows) {
    const databaseOf = databaseTests(name, row, problems);
    for (const runtime of TIER_1) {
      const tests = row?.tests[runtime];
      if (tests !== undefined && "notOffered" in tests) {
        if (row!.kind !== "deploy" || tests.notOffered.trim() === "")
          problems.push(`${name}: only a deploy target may not offer ${runtime}, with a reason`);
        continue;
      }
      if (tests === undefined || tests.length === 0) {
        problems.push(`${name} has no test for ${runtime}`);
        continue;
      }
      for (const [database, file] of databaseOf)
        if (!tests.includes(file))
          problems.push(`${name}: the ${database} test ${file} is not a test for ${runtime}`);
      for (const file of tests) {
        if (!existsSync(join(root, file))) missing.add(file);
        else if (!jobs.some(({ commands }) => runsFile(commands[runtime] ?? "", file))) {
          const on = databaseOf.filter(([, test]) => test === file).map(([database]) => database);
          const named = on.length === 0 ? "" : ` (${on.join(", ")})`;
          problems.push(`${name}: no nightly workflow runs ${file}${named} on ${runtime}`);
        }
      }
    }
  }
  return [...problems, ...[...missing].map((file) => `${file} does not exist`)];
}

/**
 * Checks a row's tests per database: each database is tested or names why it is not offered.
 * @param name - Feature. @param row - Its coverage. @param problems - Receives the problems.
 * @returns Each database with each of its test files.
 */
function databaseTests(
  name: string,
  row: FeatureCoverage | undefined,
  problems: string[],
): (readonly [Database, string])[] {
  if (row?.databases === undefined) return [];
  return DATABASES.flatMap((database) => {
    const tests = row.databases![database];
    if (tests !== undefined && "notOffered" in tests) {
      if (tests.notOffered.trim() === "")
        problems.push(`${name}: ${database} does not offer it without a reason`);
      return [];
    }
    if (tests === undefined || tests.length === 0) {
      problems.push(`${name} has no test on ${database}`);
      return [];
    }
    return tests.map((file) => [database, file] as const);
  });
}

/** @param coverage - Coverage table. @returns Features with a test, per runtime. */
export function coverageTotals(coverage = CORE_COVERAGE): CoverageTotals {
  const rows = Object.values(coverage);
  const count = (accept: (tests: FeatureCoverage["tests"]["bun"]) => boolean) =>
    Object.fromEntries(
      TIER_1.map((runtime) => [runtime, rows.filter((row) => accept(row.tests[runtime])).length]),
    );
  return {
    features: rows.length,
    tested: count((tests) => !("notOffered" in tests) && tests.length > 0),
    notOffered: count((tests) => "notOffered" in tests),
  };
}

if (import.meta.main) {
  const problems = coverageProblems({ root: join(import.meta.dir, "..") });
  if (problems.length > 0) {
    console.error(
      `A Core feature is not tested on every Tier 1 runtime:\n- ${problems.join("\n- ")}`,
    );
    process.exit(1);
  }
  const labs = { rows: Object.keys(LABS_COVERAGE), ...coverageTotals(LABS_COVERAGE) };
  console.log(JSON.stringify({ protocol: "relkit.maturity-coverage", ...coverageTotals(), labs }));
}
