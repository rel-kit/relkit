/**
 * Removed files in a code migration: removing an empty file is still a change, a file created in
 * one pass and removed in a later one is no change, and a rollback that puts back a removed file
 * says it restored it.
 */
import { expect, test } from "bun:test";
import { applyCodeRules } from "../../src/migration/code-apply.js";
import type { CodeRule } from "../../src/migration/code-migration.types.js";
import { codeRollbackResult, renderCodeMigration } from "../../src/migration/code-result.js";
import { testContext } from "./codemods/fixture.js";

/** A rule that removes the files `remove` names and creates `made.ts` from `seed.ts`. */
const rule = (remove: ReadonlySet<string>): CodeRule => ({
  id: "test-removal",
  summary: "Test rule",
  guide: "test",
  appliesTo: () => true,
  apply: (file) => {
    if (remove.has(file.path)) return { text: file.text, findings: [], removed: true };
    if (file.path === "seed.ts" && file.text === "")
      return { text: "// seeded\n", findings: [], created: [{ path: "made.ts", text: "x\n" }] };
    return { text: file.text, findings: [] };
  },
});

test("removing an empty file is a change", () => {
  const { changes } = applyCodeRules([{ path: "empty.ts", text: "" }], testContext(), [
    rule(new Set(["empty.ts"])),
  ]);
  expect(changes).toEqual([
    { path: "empty.ts", before: "", after: "", rules: ["test-removal"], removed: true },
  ]);
});

test("a file created in one pass and removed in the next is no change", () => {
  const { changes } = applyCodeRules([{ path: "seed.ts", text: "" }], testContext(), [
    rule(new Set(["made.ts"])),
  ]);
  expect(changes.map((change) => change.path)).toEqual(["seed.ts"]);
});

test("a rollback says it restored a removed file", () => {
  const file = { bytes: "", mode: 0o644 };
  const receipt = {
    edits: [
      { path: "job.ts", before: file },
      { path: "task.ts", before: file, after: file },
      { path: "new.ts", after: file },
    ],
  } as never;
  const text = renderCodeMigration(codeRollbackResult(process.cwd(), receipt, "record"));
  expect(text).toContain("  restore job.ts");
  expect(text).toContain("  update task.ts");
  expect(text).toContain("  create new.ts");
});
