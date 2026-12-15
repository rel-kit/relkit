/**
 * The cache stores no secret (design D12). The fixture's `.env` sets two secret-looking variables
 * and its configuration reads both. After `relkit dev --prepare`, `relkit check` and
 * `relkit build`, no file under `.relkit/cache` holds either value; the index records their names
 * and a digest. Changing one value in `.env` makes the next check a miss.
 */
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const BIN = resolve(import.meta.dir, "../../src/bin.ts");
const SECRETS = {
  RELKIT_TEST_API_SECRET: "sk_live_cache_secret_one_4242",
  RELKIT_TEST_DATABASE_PASSWORD: "pa55word-cache-secret-two",
} as const;

/**
 * Runs the CLI in the project, as a user does, so Bun loads the project's `.env`.
 * @param root - Project root and working directory.
 * @param args - CLI arguments.
 * @returns Exit status and both streams.
 */
function relkit(root: string, args: readonly string[]) {
  const env = { ...process.env };
  for (const name of Object.keys(SECRETS)) delete env[name];
  const result = spawnSync(process.execPath, [BIN, ...args], { cwd: root, env, encoding: "utf8" });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

/** Reads every file under `.relkit/cache`. */
async function cacheFiles(root: string): Promise<readonly string[]> {
  const directory = join(root, ".relkit/cache");
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) => readFile(join(entry.parentPath, entry.name), "utf8")),
  );
}

/** Writes the `.env` file with the given values. */
function writeEnv(root: string, values: Readonly<Record<string, string>>): Promise<void> {
  const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
  return writeFile(join(root, ".env"), `${lines.join("\n")}\n`);
}

test("no cache file holds a secret, and a changed secret is a miss", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const config = join(root, "relkit.config.ts");
  await writeFile(
    config,
    `${await readFile(config, "utf8")}
// Read during the configuration load, as a configuration that checks its credentials would.
export const credentials = [process.env.RELKIT_TEST_API_SECRET, process.env.RELKIT_TEST_DATABASE_PASSWORD];
`,
  );
  await writeEnv(root, SECRETS);
  for (const args of [["dev", "--prepare"], ["check"], ["build"]]) {
    const run = relkit(root, args);
    expect(run.code, run.output).toBe(0);
    const files = await cacheFiles(root);
    expect(files.length).toBeGreaterThan(0);
    for (const value of Object.values(SECRETS))
      expect(files.filter((text) => text.includes(value))).toEqual([]);
  }
  const index = await readFile(join(root, ".relkit/cache/index.json"), "utf8");
  for (const name of Object.keys(SECRETS)) expect(index).toContain(name);

  const hit = relkit(root, ["check"]);
  expect(hit.output).toMatch(/cache {2}hit/);
  await writeEnv(root, { ...SECRETS, RELKIT_TEST_API_SECRET: "sk_live_cache_secret_changed" });
  const changed = relkit(root, ["check"]);
  expect(changed.code, changed.output).toBe(0);
  expect(changed.output).not.toMatch(/cache {2}hit/);
}, 180_000);
