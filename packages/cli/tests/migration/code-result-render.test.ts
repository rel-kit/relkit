/**
 * `relkit migrate` prints the findings that describe its own edits apart from those left to the
 * developer, so it never asks for a change by hand that it already made.
 */
import { expect, test } from "bun:test";
import { renderCodeMigration } from "../../src/migration/code-result.js";
import { idWordRule } from "../../src/migration/code-rules/id-word.js";
import type { CodeMigrationResult } from "../../src/migration/code-migration.types.js";
import { testContext } from "./codemods/fixture.js";

const result = (status: CodeMigrationResult["status"]): CodeMigrationResult => ({
  ok: true,
  status,
  changes: [{ path: "src/a.function.ts", created: false, rules: ["named-exports"] }],
  findings: [
    {
      file: "src/a.function.ts",
      line: 2,
      rule: "named-exports",
      message: "Exported as a.",
      applied: true,
    },
    { file: "src/b.job.ts", line: 4, rule: "task-job", message: "Kept: the job stays." },
  ],
  nextSteps: [],
});

test("a write lists its own edits under Changed and keeps only the rest for the developer", () => {
  const text = renderCodeMigration(result("committed"));
  expect(text).toContain(
    "Changed (1):\n  src/a.function.ts:2  Exported as a.\n\nChange these by hand (1):\n  src/b.job.ts:4  Kept: the job stays.",
  );
});

test("a preview lists the same edits as planned changes", () => {
  const text = renderCodeMigration(result("preview"));
  expect(text).toContain("Planned changes (1):\n  src/a.function.ts:2  Exported as a.");
  expect(text).toContain("Change these by hand (1):\n  src/b.job.ts:4");
});

test("no heading is printed for an empty group", () => {
  const only = { ...result("committed"), findings: [result("committed").findings[0]!] };
  expect(renderCodeMigration(only)).not.toContain("Change these by hand");
});

test("a rule marks an edit it made as applied, and a kept id as left to the developer", () => {
  const root = "src/services/orders";
  const sources = new Map([
    [
      `${root}/service.ts`,
      'import { defineService } from "relkit";\nexport const orders = defineService({});\n',
    ],
  ]);
  const context = testContext({ sources });
  const apply = (path: string, text: string) =>
    idWordRule.apply({ path, text }, context).findings.map(({ message, applied }) => ({
      message,
      applied: applied === true,
    }));
  const moved = apply(
    `${root}/functions/create.function.ts`,
    'import { defineFunction } from "relkit";\nexport const create = defineFunction({ id: "orders.create-order", handler });\n',
  );
  expect(moved).toEqual([
    { message: "The function orders.create-order is stored as orders.createOrder.", applied: true },
  ]);
  const kept = apply(
    `${root}/cache/rate-limits.cache.ts`,
    'import { defineCache } from "relkit";\nexport const rateLimits = defineCache({ id: "orders.rate-limits", key, value });\n',
  );
  expect(kept.map(({ applied }) => applied)).toEqual([false]);
});
