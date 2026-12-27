/** Checks which Bun versions the Bun adapter serves on. The check runs in a Bun child process. */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const SOURCE = fileURLToPath(
  new URL("../../src/runtime/bun/supported-version.ts", import.meta.url),
);

function check(version: string) {
  const script = `import { assertSupportedBun } from ${JSON.stringify(SOURCE)};
try { assertSupportedBun(${JSON.stringify(version)}); } catch (error) { console.log(error.code, error.message); }`;
  return spawnSync("bun", ["-e", script], { encoding: "utf8" }).stdout.trim();
}

test.each(["1.4.1", "1.4.5", "1.5.0", "2.0.0"])("Bun %s is served", (version) => {
  expect(check(version)).toBe("");
});

test.each(["1.3.10", "1.4.0"])("Bun %s is refused with its version and the fix", (version) => {
  const message = check(version);
  expect(message).toMatch(/^RELKIT_BUN_VERSION_UNSUPPORTED RelKit needs /);
  expect(message).toContain("Bun 1.4.1 or later");
  expect(message).toContain(`this is Bun ${version}`);
  expect(message).toContain("bun upgrade");
});
