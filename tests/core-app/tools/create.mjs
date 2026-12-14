// Run by `bun` and by `node` directly: creates a project with `create-relkit`, adds an integration
// from the catalog with `relkit add`, both on that runtime. The project is created below the Core
// application, so it resolves this checkout's packages; the `node-creation` job installs packed
// packages and also checks, migrates and serves the project, with no Bun installed.
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const packages = new URL("../../../packages/", import.meta.url);
const creator = fileURLToPath(new URL("create-relkit/dist/bin.js", packages));
const cli = fileURLToPath(new URL("cli/dist/bin.js", packages));
const parent = fileURLToPath(new URL("../.relkit/", import.meta.url));

/**
 * Runs one command on this runtime and returns its output.
 * @param cwd - Working directory. @param args - Entry file and arguments.
 */
function run(cwd, args) {
  const result = spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}

await mkdir(parent, { recursive: true });
const directory = await mkdtemp(join(parent, "created-"));
try {
  run(directory, [creator, "app", "--template", "minimal", "--no-install", "--no-git", "--json"]);
  const project = join(directory, "app");
  assert.ok(existsSync(join(project, "relkit.config.ts")));
  run(project, [cli, "add", "jobs", "--provider", "postgres", "--no-install", "--json"]);
  assert.match(
    await readFile(join(project, "relkit.config.ts"), "utf8"),
    /database: \{ "?default"?: postgres\(\) \}/u,
  );
  assert.match(await readFile(join(project, "package.json"), "utf8"), /@relkit\/postgres/u);
  const name = process.versions.bun
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
  console.log(`create-relkit and relkit add passed on ${name}`);
} finally {
  await rm(directory, { recursive: true, force: true });
}
