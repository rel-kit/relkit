/** The source lines a report shows never hold a password written in them. */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";
import { projectSource } from "../../src/commands/diagnostic-source.js";

test("a credential in a source line is masked, and the lines keep their numbers", () => {
  const root = mkdtempSync(join(tmpdir(), "relkit-source-"));
  try {
    writeFileSync(join(root, "a.ts"), 'const one = 1;\nconnect("postgres://app:hunter2@db/x");\n');

    expect(projectSource(root)("a.ts")).toBe('const one = 1;\nconnect("postgres://***@db/x");\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
