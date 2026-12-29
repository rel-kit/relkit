/** Every way the launcher can fail has a code, a next step and a JSON form. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const launcher = resolve(import.meta.dir, "../../src/launcher/bin.ts");
let root = "";
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "relkit-launcher-failure-"));
});
afterAll(async () => {
  await chmod(join(root, "locked", "package.json"), 0o600).catch(() => undefined);
  await rm(root, { recursive: true, force: true });
});

function launch(name: string, args: readonly string[], env: Record<string, string> = {}) {
  const { exitCode, stdout, stderr } = Bun.spawnSync([process.execPath, launcher, ...args], {
    cwd: join(root, name),
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
    timeout: 10_000,
  });

  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

async function project(name: string, manifest: string) {
  await mkdir(join(root, name), { recursive: true });
  await writeFile(join(root, name, "package.json"), manifest);
}

test("a package.json that is not JSON is named", async () => {
  await project("broken", '{ "name": ');
  const text = launch("broken", ["dev"]);
  expect(text.exitCode).toBe(1);
  expect(text.stderr).toContain("error RELKIT_PROJECT_MANIFEST_INVALID: ");
  expect(text.stderr).toMatch(/^\S+package\.json - /u);
  // From outside the project: Bun itself reports a broken package.json of the current folder.
  const json = launch(".", ["dev", "--project-root", "broken", "--json"]);
  expect(json.stderr).toBe("");
  expect(JSON.parse(json.stdout)).toMatchObject({
    ok: false,
    error: { code: "RELKIT_PROJECT_MANIFEST_INVALID" },
  });
});

test.skipIf(process.getuid?.() === 0)("a file it may not read is a file access error", async () => {
  await project("locked", "{}");
  await chmod(join(root, "locked", "package.json"), 0o000);
  const { stderr } = launch("locked", ["dev"]);
  expect(stderr).toContain("RELKIT_FILE_ACCESS");
  expect(stderr).not.toMatch(/^EACCES/u);
});

test("the shared flags may come before `create`", async () => {
  await mkdir(join(root, "empty"), { recursive: true });
  const { stdout } = launch("empty", ["--verbose", "--json", "create", "demo", "--nope"]);
  expect(JSON.parse(stdout)).toMatchObject({ error: { code: "RELKIT_CREATE_USAGE" } });
});
