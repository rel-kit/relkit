/**
 * The newcomer tests run `relkit check`, `relkit deploy init` and wrangler through `run()`. When one
 * fails, its own diagnostics are on stdout, so the error must carry them or the test's output only
 * says that the command failed.
 */
import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { run } from "../../scripts/railway-newcomer/project.ts";

test("a failed command's error carries the end of its output", async () => {
  await expect(
    run(
      ["sh", "-c", "echo first; echo 'error RELKIT_CHECK_FAILED: route is wrong'; exit 3"],
      tmpdir(),
    ),
  ).rejects.toThrow("(exit 3):\nfirst\nerror RELKIT_CHECK_FAILED: route is wrong");
});

test("a command that passes returns its output", async () => {
  expect(await run(["sh", "-c", "echo ready"], tmpdir())).toBe("ready\n");
});
