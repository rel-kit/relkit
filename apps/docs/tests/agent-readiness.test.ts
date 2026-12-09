/** Tests the agent-readiness regression rule and the recorded afdocs baseline. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  compareToBaseline,
  type AfdocsBaseline,
  type AfdocsReport,
  type CheckStatus,
} from "../lib/agent-readiness.js";

const baseline = (await Bun.file(
  resolve(import.meta.dir, "../data/afdocs-baseline.json"),
).json()) as AfdocsBaseline;

const report = (overall: number, statuses: Record<string, CheckStatus>): AfdocsReport => ({
  results: Object.entries(statuses).map(([id, status]) => ({ id, status, message: "m" })),
  scoring: { overall, categoryScores: {} },
});

const same = (): Record<string, CheckStatus> => ({ ...baseline.checks });

test("the baseline records the P0-10 scorecard", () => {
  expect(baseline.overall).toBe(76);
  expect(Object.keys(baseline.checks)).toHaveLength(28);
  expect(Object.keys(baseline.categories)).toHaveLength(7);
});

test("a report equal to the baseline passes", () => {
  expect(compareToBaseline(report(76, same()), baseline).regressions).toEqual([]);
});

test("a lower overall score fails", () => {
  expect(compareToBaseline(report(75, same()), baseline).regressions[0]).toContain(
    "below the baseline 76",
  );
});

test("a check that ends worse than the baseline fails, and one that improves does not", () => {
  const statuses = { ...same(), "llms-txt-exists": "fail", "llms-txt-size": "pass" } as Record<
    string,
    CheckStatus
  >;
  const { regressions, notes } = compareToBaseline(report(90, statuses), baseline);
  expect(regressions).toHaveLength(1);
  expect(regressions[0]).toContain("llms-txt-exists fell from pass to fail");
  expect(notes.some((note) => note.startsWith("llms-txt-size improved"))).toBe(true);
});

test("an accepted deviation passes up to its recorded status and no further", () => {
  const accepted = baseline.accepted[0];
  expect(accepted).toBeDefined();
  const warn = { ...same(), [accepted!.check]: accepted!.status };
  expect(compareToBaseline(report(80, warn), baseline).regressions).toEqual([]);
  const fail = { ...same(), [accepted!.check]: "fail" } as Record<string, CheckStatus>;
  expect(compareToBaseline(report(80, fail), baseline).regressions).toHaveLength(1);
});

test("a check missing from the report, or new and not passing, fails", () => {
  const statuses = same();
  delete statuses["cache-header-hygiene"];
  expect(compareToBaseline(report(80, statuses), baseline).regressions[0]).toContain(
    "missing from the report",
  );
  const added = { ...same(), "a-new-check": "warn" } as Record<string, CheckStatus>;
  expect(compareToBaseline(report(80, added), baseline).regressions[0]).toContain(
    "a-new-check is new",
  );
});
