/**
 * Fails when a Core feature has no test for a Tier 1 runtime, when a listed file does not exist, or
 * when no nightly workflow runs it on that runtime. The table is `maturity-coverage-table.ts`.
 *
 *   bun scripts/maturity-coverage.ts
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CORE_COVERAGE } from "./maturity-coverage-table.js";
import { TIER_1, type FeatureCoverage } from "./maturity-coverage.types.js";
import { MATURITY_FEATURES, type MaturityFeature } from "./maturity-features.js";
import { runsFile, runtimeJobs } from "./maturity-workflows.js";

/** The table and what it is held against; a test passes fixtures. */
export interface CoverageInput {
  readonly root: string;
  readonly features?: readonly Pick<MaturityFeature, "name" | "tier">[];
  readonly coverage?: Readonly<Record<string, FeatureCoverage>>;
}

/** Totals of the table, for the report. */
export interface CoverageTotals {
  readonly features: number;
  readonly tested: Readonly<Record<string, number>>;
  readonly notOffered: Readonly<Record<string, number>>;
}

/**
 * Compares the coverage table with the maturity table, the files and the workflows.
 * @param input - Repository root, and the tables to check.
 * @returns One message per problem; empty when every Core feature is covered.
 */
export function coverageProblems(input: CoverageInput): string[] {
  const { root, features = MATURITY_FEATURES, coverage = CORE_COVERAGE } = input;
  const problems: string[] = [];
  const core = features.filter(({ tier }) => tier === "core");
  const names = new Set(core.map(({ name }) => name));
  for (const name of Object.keys(coverage))
    if (!names.has(name)) problems.push(`${name} is in the coverage table but is not Core`);
  const jobs = runtimeJobs(root).filter(({ nightly }) => nightly);
  const missing = new Set<string>();
  for (const { name } of core) {
    const row = coverage[name];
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
      for (const file of tests) {
        if (!existsSync(join(root, file))) missing.add(file);
        else if (!jobs.some(({ commands }) => runsFile(commands[runtime] ?? "", file)))
          problems.push(`${name}: no nightly workflow runs ${file} on ${runtime}`);
      }
    }
  }
  return [...problems, ...[...missing].map((file) => `${file} does not exist`)];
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
  console.log(JSON.stringify({ protocol: "relkit.maturity-coverage", ...coverageTotals() }));
}
