/**
 * A project made by `create-relkit` starts from a full cache (task 4.9 of `fast-start-and-build`):
 * the preparation step's `relkit dev --prepare` stores the check, so the first `relkit dev` of the
 * `minimal` template finds it and evaluates no application module before "Ready". The template's
 * packages are linked from the workspace instead of installed.
 */
import { afterEach, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, realpath, rename, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { generateProject } from "../src/generate.js";
import { normalizeCreateOptions } from "../src/options.js";

const repository = resolve(import.meta.dir, "../../..");
const templateRoot = join(repository, "templates/default/v1");
const cli = join(repository, "packages/cli/src/bin.ts");
/** Packages the template imports, from workspace packages that declare them. */
const LINKS: Readonly<Record<string, string>> = {
  relkit: "packages/create-relkit/node_modules/relkit",
  effect: "packages/create-relkit/node_modules/effect",
  zod: "examples/commerce/node_modules/zod",
  "@scalar/hono-api-reference": "examples/commerce/node_modules/@scalar/hono-api-reference",
  // The type-check of `dev --prepare` reads the template's tests and the Bun types.
  "@relkit/testing": "examples/commerce/node_modules/@relkit/testing",
  "@types/bun": "examples/commerce/node_modules/@types/bun",
};
const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

/**
 * Runs `relkit dev --timings` until "Ready" and returns what it printed.
 * @param root - Project root.
 * @returns Output.
 */
function devUntilReady(root: string): Promise<string> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [cli, "dev", "--timings"], {
      cwd: root,
      env: { ...process.env, PORT: "0", NO_COLOR: "1" },
    });
    let output = "";
    const timer = setTimeout(() => child.kill("SIGINT"), 90_000);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      if (/\n\s+total\s+\d+ ms/u.test(output)) child.kill("SIGINT");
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

test("the minimal template's first dev start evaluates no application module", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-prepared-start-"));
  roots.push(root);
  const created = await generateProject(
    normalizeCreateOptions(["prepared", "--template", "minimal", "--no-install", "--no-git"]),
    { cwd: root, templateRoot },
  );
  for (const [name, source] of Object.entries(LINKS)) {
    const target = join(created.destination, "node_modules", name);
    await mkdir(dirname(target), { recursive: true });
    await symlink(await realpath(join(repository, source)), target, "dir");
  }
  // As creation does (`generate-preparation.ts`, `generate-stage.ts`): the check runs in a stage
  // directory, which is then renamed to the destination.
  const stage = `${created.destination}-stage`;
  await rename(created.destination, stage);
  const prepared = spawnSync(process.execPath, [cli, "dev", "--prepare", "--project-root", stage], {
    cwd: stage,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
  expect(prepared.status, `${prepared.stdout}${prepared.stderr}`).toBe(0);
  await rename(stage, created.destination);

  const output = await devUntilReady(created.destination);
  const table = output.slice(output.indexOf("timings"));
  expect(table).toMatch(/cache: hit/u);
  expect(table).not.toMatch(/evaluate modules/u);
}, 180_000);
