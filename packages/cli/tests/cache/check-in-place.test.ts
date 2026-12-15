/**
 * `relkit check` from its executable (design D14). A project unchanged since its last successful
 * check is checked in the starter's own process: no other process starts. A changed project runs
 * in stages, and its evaluator has exited before its compiler starts. A project whose stamps hold
 * but whose content changed is handed back from the starter's lookup to the stages, and a failed
 * check leaves no stamps, so the next one runs in stages.
 */
import { afterEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { editUnderStamps, HANDLER } from "./edit-under-stamps.js";
import { join, resolve } from "node:path";
import { CHECK_STAMPS_FILE } from "../../src/check-stamps.js";
import { sampleProcesses } from "./process-sampler.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();
const bin = resolve(import.meta.dir, "../../src/bin.ts");
const children: Bun.Subprocess[] = [];
afterEach(() => {
  for (const child of children.splice(0)) child.kill("SIGKILL");
});

/**
 * Copies the minimal fixture with a strict `tsconfig.json`, so the project's compiler runs.
 * @returns The project root.
 */
async function project() {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const compilerOptions = {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  };
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({ compilerOptions, include: ["src/**/*.ts", "relkit.config.ts"] }),
  );
  return root;
}

/**
 * Runs the executable's `relkit check --timings=json`, as a terminal would.
 * @param root - Project root.
 * @param extra - More arguments.
 * @returns Exit status, standard output, the names of the stages that ran and the cache outcome.
 */
async function check(root: string, extra: readonly string[] = []) {
  // From the project's directory: a command line holding the root would read as its compiler.
  const child = Bun.spawn([process.execPath, bin, "check", "--timings=json", ...extra], {
    cwd: root,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  children.push(child);
  const [stdout, stderr, status] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const document = stderr.split("\n").find((line) => line.startsWith('{"timings"'));
  const { timings } = JSON.parse(document ?? '{"timings":{"stages":[]}}') as {
    readonly timings: { readonly stages: readonly { name: string; detail?: string }[] };
  };
  const outcome = timings.stages.find(({ name }) => name === "cache.outcome")?.detail;
  return { status, stdout, outcome, names: timings.stages.map(({ name }) => name) };
}

/**
 * Checks until a check ends in the starter without a compiler: the first check publishes the
 * artifacts after its type-check, the next one type-checks against them and stores its verdict.
 * @param root - Project root.
 * @param extra - More arguments; the stamps hold only for the same arguments.
 */
async function settle(root: string, extra: readonly string[] = []) {
  for (let run = 0; run < 4; run += 1) {
    const checked = await check(root, extra);
    expect(checked.status).toBe(0);
    if (!checked.names.some((name) => name === "compiler.typecheck" || name.startsWith("check.")))
      return;
  }
  throw new Error("The check never ended in the starter.");
}

test("an unchanged project is checked without another process", async () => {
  const root = await project();
  await settle(root);
  const sampler = sampleProcesses(root);
  const checked = await check(root);
  const life = await sampler.stop();
  expect(checked.status).toBe(0);
  expect(checked.stdout).toContain("cache  hit");
  expect(checked.stdout).toContain(`Checked ${root}`);
  expect(life.grandchildren).toEqual([]);
  expect(existsSync(join(root, CHECK_STAMPS_FILE))).toBe(true);
}, 120_000);

test("a changed project runs in stages, its evaluator gone before its compiler", async () => {
  const root = await project();
  await settle(root);
  const source = await readFile(join(root, HANDLER), "utf8");
  await writeFile(join(root, HANDLER), source.replace("Hello, ", "Hi, "));
  const sampler = sampleProcesses(root);
  const checked = await check(root);
  const life = await sampler.stop();
  expect(checked.status).toBe(0);
  expect(checked.names).toContain("check.stage.prepare");
  expect(checked.names).not.toContain("check.stage.lookup");
  expect(life.evaluator).toBeDefined();
  expect(life.compiler).toBeDefined();
  expect(life.evaluator!.last).toBeLessThan(life.compiler!.first);
}, 120_000);

test("content changed under unchanged stamps is handed back to the stages", async () => {
  const root = await project();
  await settle(root);
  await editUnderStamps(root, "Howdy, ");
  const sampler = sampleProcesses(root);
  const checked = await check(root);
  const life = await sampler.stop();
  expect(checked.status).toBe(0);
  // The lookup in the starter prints nothing: the result is printed once, by the last stage.
  expect(checked.stdout.split(`Checked ${root}`)).toHaveLength(2);
  expect(checked.stdout).not.toContain("cache  hit");
  expect(checked.names).toEqual(
    expect.arrayContaining(["check.stage.lookup", "check.stage.prepare", "project.evaluate"]),
  );
  expect(life.evaluator!.last).toBeLessThan(life.compiler!.first);
}, 120_000);

test("a handed-back check with --json prints one JSON document", async () => {
  const root = await project();
  await settle(root, ["--json"]);
  await editUnderStamps(root, "Howdy, ");
  const checked = await check(root, ["--json"]);
  expect(checked.status).toBe(0);
  expect(checked.names).toContain("check.stage.lookup");
  const documents = checked.stdout.split("\n").filter((line) => line.trim() !== "");
  expect(documents).toHaveLength(1);
  expect(JSON.parse(documents[0]!)).toMatchObject({ ok: true });
}, 120_000);

test("a damaged entry found by the starter's lookup still shows in the timings", async () => {
  const root = await project();
  await settle(root);
  const results = join(root, ".relkit/cache/results");
  for (const name of await readdir(results))
    await writeFile(join(results, name), `${await readFile(join(results, name), "utf8")} `);
  // The type-check verdict still holds, so the prepare stage publishes the check itself.
  const checked = await check(root);
  expect(checked.status).toBe(0);
  expect(checked.names).toContain("project.evaluate");
  expect(checked.outcome).toBe("miss (damaged entry removed)");
}, 120_000);

test("a failed check leaves no stamps, so the next check runs in stages", async () => {
  const root = await project();
  await settle(root);
  const source = await readFile(join(root, HANDLER), "utf8");
  await writeFile(join(root, HANDLER), `${source}\nexport const broken: number = "text";\n`);
  const failed = await check(root);
  expect(failed.status).toBe(1);
  expect(existsSync(join(root, CHECK_STAMPS_FILE))).toBe(false);
  const again = await check(root);
  expect(again.status).toBe(1);
  expect(again.names).not.toContain("check.stage.lookup");
}, 120_000);
