/**
 * The Labs capabilities of `relkit/database` (filters, read replicas, views, hooks and the audit
 * trail) are Labs and off the Core coverage table, and the rule for moving one to Core holds: the
 * move fails the checks until its Tier 1 tests run nightly on Bun, Node 22 and Node 24, its docs page
 * drops the Labs badge, and its `@experimental` tags go, all in the same change.
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { coverageProblems } from "../../scripts/maturity-coverage.ts";
import { CORE_COVERAGE } from "../../scripts/maturity-coverage-table.ts";
import { MATURITY_FEATURES, maturityProblems } from "../../scripts/maturity.ts";
import { labsSourcesInCore } from "../../scripts/maturity-features.ts";

const root = resolve(import.meta.dir, "../..");
const LABS = [
  "Database filters",
  "Read replicas",
  "Database views",
  "Entity hooks and audit trail",
] as const;
const promoted = (name: string) =>
  MATURITY_FEATURES.map((feature) =>
    feature.name === name ? { ...feature, tier: "core" as const } : feature,
  );

test("the database capabilities of phase 9 are Labs and have no Core coverage row", () => {
  const tierOf = new Map(MATURITY_FEATURES.map(({ name, tier }) => [name, tier]));
  for (const name of LABS) {
    expect(tierOf.get(name)).toBe("labs");
    expect(CORE_COVERAGE[name]).toBeUndefined();
  }
});

test("moving one to Core without Tier 1 tests that run nightly fails", () => {
  for (const name of LABS) {
    const problems = coverageProblems({ root, features: promoted(name), coverage: CORE_COVERAGE });
    for (const runtime of ["bun", "node22", "node24"])
      expect(problems).toContain(`${name} has no test for ${runtime}`);
  }
});

test("moving one to Core without its docs badge and tags in the same change fails", () => {
  for (const name of LABS) {
    const features = promoted(name);
    const problems = maturityProblems(root, features);
    const route = MATURITY_FEATURES.find((feature) => feature.name === name)!.docs[0]!;
    expect(problems).toContain(`${route} is flagged Labs but documents Core feature ${name}`);
    expect(
      problems.some((problem) => problem.includes("must not tag declarations @experimental")),
    ).toBe(true);
  }
  expect(
    labsSourcesInCore(promoted("Database views")).has(
      "packages/relkit/src/database/define-view.ts",
    ),
  ).toBe(false);
  expect(labsSourcesInCore().has("packages/relkit/src/database/define-view.ts")).toBe(true);
});
