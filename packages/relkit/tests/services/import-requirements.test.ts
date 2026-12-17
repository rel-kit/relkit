/**
 * The requirement rule `relkit check` and startup share (design D10 and D11, task 3.6): a kind the
 * application has no entry for, several entries without a name, and a named entry, a single entry or
 * a `default` entry.
 */
import { describe, expect, it } from "vitest";
import { importRequirementIssues } from "../../src/services/index.js";

const input = (options: Readonly<Record<string, unknown>> = {}) => ({
  service: "payments",
  packageName: "@acme/moyasar",
  requirements: [
    { kind: "cache", labels: ["default"] },
    { kind: "storage", labels: ["receipts"] },
  ],
  options,
});
const entries =
  (table: Readonly<Record<string, readonly string[]>>) =>
  (capability: string): readonly string[] =>
    table[capability] ?? [];

describe("importRequirementIssues", () => {
  it("needs an entry for each kind", () => {
    expect(
      importRequirementIssues([input()], entries({ cache: ["default"] })).map(
        (issue) => issue.code,
      ),
    ).toEqual(["RELKIT_SERVICE_IMPORT_REQUIREMENT"]);
  });

  it("needs a name when several entries can serve a kind", () => {
    const issues = importRequirementIssues(
      [input()],
      entries({ cache: ["default"], bucket: ["eu", "us"] }),
    );
    expect(issues).toEqual([
      expect.objectContaining({ code: "RELKIT_CONNECTION_REQUIRED", service: "payments" }),
    ]);
    expect(issues[0]?.message).toContain('bucket: "eu"');
  });

  it("is met by a named entry, an entry per label, one entry or a default entry", () => {
    const table = entries({ cache: ["live", "default"], bucket: ["eu", "us"] });
    expect(importRequirementIssues([input({ bucket: "eu" })], table)).toEqual([]);
    expect(importRequirementIssues([input({ bucket: { receipts: "us" } })], table)).toEqual([]);
    expect(
      importRequirementIssues([input()], entries({ cache: ["live"], bucket: ["eu"] })),
    ).toEqual([]);
  });
});
