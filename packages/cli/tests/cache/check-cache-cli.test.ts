/**
 * The cache through the CLI, in this process. A second check of an unchanged project starts no
 * evaluator, says `cache  hit` and returns the same JSON result; a check that fails is checked
 * again on the next run; a deleted generated file is written back on a hit; `--timings` names
 * the lookup's outcome, a damaged entry included. `--no-cache`
 * evaluates everything and still stores, so the next plain run hits; `relkit cache clear` removes
 * `.relkit/cache` only and succeeds when it is absent; `relkit dev --prepare` leaves a cache the
 * next check hits.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../src/main.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

/**
 * Runs one CLI invocation and collects both streams.
 * @param args - CLI arguments.
 * @returns Exit status and the lines written to each stream.
 */
async function run(args: readonly string[]) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await runCli(args, {
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
    installSignalHandlers: false,
  });
  return { code, stdout: stdout.flatMap((text) => text.split("\n")), stderr };
}

/**
 * Runs `relkit check --timings=json` and reads which stages ran.
 * @param root - Project root.
 * @param extra - More arguments.
 * @returns The exit status, standard output and the stage names.
 */
async function timedCheck(root: string, extra: readonly string[] = []) {
  const result = await run(["check", "--project-root", root, "--timings=json", ...extra]);
  const document = result.stderr.find((line) => line.startsWith('\n{"timings"'));
  const { timings } = JSON.parse(document!.trim()) as {
    readonly timings: { readonly stages: readonly { readonly name: string }[] };
  };
  return { ...result, stages: timings.stages.map(({ name }) => name) };
}

const HIT = /^cache {2}hit, \d+ files unchanged$/;

test("a second check starts no evaluator and returns the same result", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const first = await timedCheck(root);
  const second = await timedCheck(root);
  expect(first.code).toBe(0);
  expect(second.code).toBe(0);
  expect(first.stages).toContain("project.evaluate");
  expect(second.stages).not.toContain("project.evaluate");
  expect(second.stages).not.toContain("evaluator.load");
  expect(first.stdout.some((line) => HIT.test(line))).toBe(false);
  expect(second.stdout.filter((line) => HIT.test(line))).toHaveLength(1);
  const json = async () => (await run(["check", "--project-root", root, "--json"])).stdout;
  expect(await json()).toEqual(await json());
  const cold = await run(["check", "--project-root", root, "--json", "--no-cache"]);
  expect(await json()).toEqual(cold.stdout);
}, 120_000);

test("a failed check is reported again on the next run", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  const service = join(root, "src/hello/service.ts");
  await writeFile(
    service,
    `${await readFile(service, "utf8")}\nexport const broken: number = "text";\n`,
  );
  const first = await timedCheck(root);
  const second = await timedCheck(root);
  expect(first.code).not.toBe(0);
  expect(second.code).toBe(first.code);
  expect(second.stdout).toEqual(first.stdout);
}, 120_000);

test("a check that ends with an error diagnostic is not stored", async () => {
  const root = await copyProject("tests/compiler/fixtures/error-duplicate-id");
  const first = await timedCheck(root);
  const second = await timedCheck(root);
  expect(first.code).not.toBe(0);
  expect(second.code).toBe(first.code);
  expect(second.stdout).toEqual(first.stdout);
  expect(second.stages).toContain("project.evaluate");
}, 120_000);

test("--timings names a damaged entry the lookup removed", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  expect((await run(["check", "--project-root", root])).code).toBe(0);
  const results = join(root, ".relkit/cache/results");
  for (const file of await readdir(results)) await writeFile(join(results, file), "{");
  const damaged = await run(["check", "--project-root", root, "--timings"]);
  expect(damaged.code).toBe(0);
  expect(
    damaged.stderr.some((line) => /^ +cache: miss \(damaged entry removed\) +\d+ ms$/.test(line)),
  ).toBe(true);
  const hit = await run(["check", "--project-root", root, "--timings"]);
  expect(hit.code).toBe(0);
  expect(hit.stderr.some((line) => /^ +cache: hit +\d+ ms$/.test(line))).toBe(true);
}, 120_000);

test("a hit writes back a deleted generated file", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  expect((await run(["check", "--project-root", root])).code).toBe(0);
  const graph = join(root, ".relkit/generated/application.graph.json");
  const text = await readFile(graph, "utf8");
  await rm(graph);
  const second = await timedCheck(root);
  expect(second.stages).not.toContain("project.evaluate");
  expect(await readFile(graph, "utf8")).toBe(text);
}, 120_000);

test("--no-cache evaluates everything and the next plain run hits", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  expect((await run(["check", "--project-root", root])).code).toBe(0);
  const uncached = await timedCheck(root, ["--no-cache"]);
  expect(uncached.stages).toContain("project.evaluate");
  expect(uncached.stdout.some((line) => HIT.test(line))).toBe(false);
  const next = await timedCheck(root);
  expect(next.stages).not.toContain("project.evaluate");
}, 120_000);

test("cache clear removes .relkit/cache only and succeeds without one", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  expect((await run(["cache", "clear", "--project-root", root])).code).toBe(0);
  expect((await run(["check", "--project-root", root])).code).toBe(0);
  expect(existsSync(join(root, ".relkit/cache/index.json"))).toBe(true);
  const cleared = await run(["cache", "clear", "--project-root", root]);
  expect(cleared.code).toBe(0);
  expect(cleared.stdout).toEqual(["Removed .relkit/cache"]);
  expect(existsSync(join(root, ".relkit/cache"))).toBe(false);
  expect(existsSync(join(root, ".relkit/generated/application.graph.json"))).toBe(true);
  expect((await timedCheck(root)).stages).toContain("project.evaluate");
  expect((await run(["cache", "drop", "--project-root", root])).code).toBe(2);
}, 120_000);

test("dev --prepare leaves a cache the next check hits", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  expect((await run(["dev", "--prepare", "--project-root", root])).code).toBe(0);
  const next = await timedCheck(root);
  expect(next.code).toBe(0);
  expect(next.stages).not.toContain("project.evaluate");
}, 120_000);
