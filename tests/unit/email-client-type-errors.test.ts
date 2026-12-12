/** A missing email operation or option is a type error whose text names the entry, the adapter and
 * the capability. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");

test("tsc names the entry, the adapter and the capability for cancel and scheduledAt", () => {
  const result = Bun.spawnSync(
    [
      process.execPath,
      "x",
      "tsc",
      "-p",
      "tests/types/registry-emails-errors/tsconfig.json",
      "--pretty",
      "false",
    ],
    { cwd: root, stdout: "pipe", stderr: "pipe", timeout: 240_000 },
  );
  const output = result.stdout.toString() + result.stderr.toString();
  const errors = output.split("\n").filter((line) => /error TS\d+/.test(line));
  expect(result.exitCode).not.toBe(0);
  expect(errors).toHaveLength(2);
  const [cancel, scheduledAt] = errors;
  expect(cancel).toContain("errors.ts(13,");
  expect(output).toContain('"providers.transactional (plain-mail) does not support cancel"');
  expect(scheduledAt).toContain("errors.ts(14,");
  expect(scheduledAt).toContain(
    '"providers.transactional (plain-mail) does not support scheduledAt"',
  );
}, 300_000);
