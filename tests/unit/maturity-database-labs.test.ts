/**
 * The four capabilities of `relkit/database` (filters, read replicas, views, hooks and the audit
 * trail) are Core, and the rule for a Core feature holds for them: a Tier 1 test on each runtime, a
 * docs page without the Labs badge, and no `@experimental` tag in their sources.
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { coverageProblems } from "../../scripts/maturity-coverage.ts";
import { CORE_COVERAGE } from "../../scripts/maturity-coverage-table.ts";
import { MATURITY_FEATURES, maturityProblems } from "../../scripts/maturity.ts";
import { LABS_SOURCES_BY_FEATURE, labsSourcesInCore } from "../../scripts/maturity-features.ts";

const root = resolve(import.meta.dir, "../..");
const CAPABILITIES = [
  "Database filters",
  "Read replicas",
  "Database views",
  "Entity hooks and audit trail",
] as const;
const demoted = (name: string) =>
  MATURITY_FEATURES.map((feature) =>
    feature.name === name ? { ...feature, tier: "labs" as const } : feature,
  );

test("the database capabilities are Core and have a Core coverage row on each database", () => {
  const tierOf = new Map(MATURITY_FEATURES.map(({ name, tier }) => [name, tier]));
  for (const name of CAPABILITIES) {
    expect(tierOf.get(name)).toBe("core");
    expect(CORE_COVERAGE[name]?.databases).toBeDefined();
  }
});

test("a Core coverage row that loses its tests fails the coverage check", () => {
  for (const name of CAPABILITIES) {
    const row = { ...CORE_COVERAGE[name]!, tests: { bun: [], node22: [], node24: [] } };
    const problems = coverageProblems({
      root,
      features: MATURITY_FEATURES,
      coverage: { ...CORE_COVERAGE, [name]: row },
    });
    for (const runtime of ["bun", "node22", "node24"])
      expect(problems).toContain(`${name} has no test for ${runtime}`);
  }
});

// Each case scans the repository's docs and sources, as `maturity.test.ts` does; CI containers are
// slower than a laptop, so the cases get the same 30 s budget as that suite.
test.each(CAPABILITIES)(
  "%s is Core: its docs page carries no Labs badge and its sources no @experimental tag",
  (name) => {
    expect(maturityProblems(root, MATURITY_FEATURES)).toEqual([]);
    const route = MATURITY_FEATURES.find((feature) => feature.name === name)!.docs[0]!;
    // The same page flagged Labs while the feature is Core fails the check.
    expect(maturityProblems(root, demoted(name))).toContain(
      `${route} needs "labs: true" (${name})`,
    );
  },
  30_000,
);

test("no database source is exempt from the Core tag check", () => {
  for (const name of CAPABILITIES) expect(Object.keys(LABS_SOURCES_BY_FEATURE)).not.toContain(name);
  expect([...labsSourcesInCore()].filter((file) => file.includes("/database/"))).toEqual([]);
}, 30_000);
