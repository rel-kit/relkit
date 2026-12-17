/**
 * A result the development check worker stores is one `relkit check` finds. The configuration
 * enumerates `process.env`, so the entry is keyed on the set of variable names, and the worker is
 * a forked child of `relkit dev --timings`; both commands run with the same environment, as a
 * person's two commands in one shell do. The second command must be a hit. The variables a fork
 * adds are pinned in `check-key-reach.test.ts`.
 */
import { expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const BIN = resolve(import.meta.dir, "../../src/bin.ts");

/**
 * Runs `relkit dev --timings` until the server is ready, then stops it.
 * @param root - Project root and working directory.
 * @returns Everything the command printed.
 */
function devUntilReady(root: string): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [BIN, "dev", "--timings"], {
      cwd: root,
      env: { ...process.env, PORT: "0" },
    });
    let output = "";
    const timer = setTimeout(() => child.kill("SIGINT"), 60_000);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      if (/\bReady\b/u.test(output)) child.kill("SIGINT");
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("error", fail);
    child.on("close", () => {
      clearTimeout(timer);
      done(output);
    });
  });
}

test("relkit check hits the entry the dev worker stored", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const config = join(root, "relkit.config.ts");
  await writeFile(
    config,
    `${await readFile(config, "utf8")}\nexport const variables = Object.keys(process.env).length;\n`,
  );
  const dev = await devUntilReady(root);
  expect(dev).toContain("store the result in the cache");
  const check = spawnSync(process.execPath, [BIN, "check"], {
    cwd: root,
    env: { ...process.env, PORT: "0" },
    encoding: "utf8",
  });
  expect(check.status, `${check.stdout}${check.stderr}`).toBe(0);
  expect(check.stdout).toMatch(/cache {2}hit/u);
}, 120_000);
