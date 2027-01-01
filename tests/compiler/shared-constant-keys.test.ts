/** Two constants files with the same key: the project checks, and only the flat type leaves the key out. */
import { expect, test } from "bun:test";
import { generateContextRegistry } from "../../packages/cli/src/compiler/context-registry.ts";
import { compileFixture } from "./fixture-runner.ts";

test("a key two constants files have leaves the flat constants type, not the check", async () => {
  const run = await compileFixture("valid-shared-constant-keys");
  expect(run.diagnostics).toEqual([]);
  const registry = generateContextRegistry(run.extracted, { projectRoot: run.temporaryRoot });
  const line = registry.split("\n").find((text) => text.startsWith("    readonly constants:"));
  expect(line?.match(/Omit<[^>]*>, "maxItems">/gu)).toHaveLength(2);
  expect(line).not.toContain("pageSize");
});
