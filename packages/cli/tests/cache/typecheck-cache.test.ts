/**
 * The type-check through the cache, in this process (design D10). A check of an unchanged
 * project starts no compiler the second time; a changed file that no descriptor imports runs it
 * again although the check itself is a hit; a `tsconfig` that includes files outside the root
 * runs it every time, and a file outside the root that a compiled file imports or references is
 * hashed. With its incremental state a type error is reported exactly as without it, and the
 * evaluator process has exited before the compiler process starts, in a check and in a build.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../src/main.js";
import { checkProject } from "../../src/commands/check.js";
import { sampleProcesses } from "./process-sampler.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

/** A strict project configuration; `include` decides what else the compiler reads. */
function tsconfig(include: readonly string[] = []) {
  return JSON.stringify({
    compilerOptions: {
      target: "ES2022",
      module: "ESNext",
      moduleResolution: "Bundler",
      strict: true,
      noEmit: true,
      skipLibCheck: true,
    },
    include: ["src/**/*.ts", "tests/**/*.ts", "relkit.config.ts", ...include],
  });
}

/** One stage of a `--timings=json` document. */
interface Stage {
  readonly name: string;
  readonly start: number;
  readonly duration: number;
}

/**
 * Copies the minimal fixture with a `tsconfig.json` and a test file no descriptor imports.
 * @param include - More `include` entries.
 * @returns The project root.
 */
async function project(include: readonly string[] = []) {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(root, "tsconfig.json"), tsconfig(include));
  await mkdir(join(root, "tests"), { recursive: true });
  await writeFile(join(root, "tests/extra.ts"), "export const extra: number = 1;\n");
  return root;
}

/**
 * Copies the fixture one directory down, so files can sit outside its root inside the copy.
 * @returns The project root and the directory around it.
 */
async function nested() {
  const outer = await project();
  const root = join(outer, "app");
  await mkdir(root);
  for (const name of await readdir(outer))
    if (name !== "app") await rename(join(outer, name), join(root, name));
  return { root, outer };
}

/**
 * Runs `relkit check --timings=json`.
 * @param root - Project root.
 * @param extra - More arguments.
 * @returns Exit status, standard output lines and the stages that ran.
 */
async function check(root: string, extra: readonly string[] = []) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await runCli(["check", "--project-root", root, "--timings=json", ...extra], {
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
    installSignalHandlers: false,
  });
  const document = stderr.find((line) => line.startsWith('\n{"timings"'));
  const { timings } = JSON.parse(document!.trim()) as {
    readonly timings: { readonly stages: readonly Stage[] };
  };
  const names = timings.stages.map(({ name }) => name);
  return { code, stdout: stdout.join("\n"), stages: timings.stages, names };
}

test("an unchanged project starts no compiler", async () => {
  const root = await project();
  const first = await check(root);
  // The first check published the artifacts after type-checking against none: this one
  // type-checks against them and stores the verdict.
  const second = await check(root);
  const third = await check(root);
  expect(first.code).toBe(0);
  expect(third.code).toBe(0);
  expect(first.names).toContain("compiler.typecheck");
  expect(second.names).toContain("compiler.typecheck");
  expect(third.names).not.toContain("compiler.typecheck");
  expect(existsSync(join(root, ".relkit/cache/typecheck/development.json"))).toBe(true);
}, 120_000);

test("changing a file no descriptor imports runs the type-check, not the check", async () => {
  const root = await project();
  await check(root);
  await check(root);
  await writeFile(join(root, "tests/extra.ts"), "export const extra: number = 2;\n");
  const changed = await check(root);
  expect(changed.code).toBe(0);
  expect(changed.names).not.toContain("project.evaluate");
  expect(changed.names).toContain("compiler.typecheck");
}, 120_000);

test("a tsconfig that includes files outside the root runs the type-check every time", async () => {
  const root = await project(["../shared-types/**/*.ts"]);
  await check(root);
  const second = await check(root);
  expect(second.code).toBe(0);
  expect(second.names).not.toContain("project.evaluate");
  expect(second.names).toContain("compiler.typecheck");
}, 120_000);

test("a type error with incremental state equals the one without it", async () => {
  const root = await project();
  const service = join(root, "src/hello/service.ts");
  const text = `${await readFile(service, "utf8")}\nexport const broken: number = "text";\n`;
  await writeFile(service, text);
  const located = (diagnostics: readonly { readonly code: string }[]) =>
    diagnostics.filter(({ code }) => code.startsWith("TS"));
  const plain = located((await checkProject({ projectRoot: root })).diagnostics);
  expect(plain.length).toBeGreaterThan(0);
  for (let run = 0; run < 2; run += 1) {
    const stateful = await checkProject({ projectRoot: root, cache: "reuse" });
    expect(stateful.ok).toBe(false);
    expect(located(stateful.diagnostics)).toEqual(plain);
  }
  expect(existsSync(join(root, ".relkit/cache/typecheck/development.tsbuildinfo"))).toBe(true);
}, 120_000);

test("the evaluator has exited before the compiler starts, in a check and in a build", async () => {
  for (const command of ["check", "build"] as const) {
    const root = await project();
    const sampler = sampleProcesses(root);
    const code = await runCli([command, "--project-root", root, "--no-cache"], {
      io: { stdout: () => undefined, stderr: () => undefined },
      installSignalHandlers: false,
    });
    const life = await sampler.stop();
    expect(code).toBe(0);
    expect(life.evaluator).toBeDefined();
    expect(life.compiler).toBeDefined();
    expect(life.evaluator!.last).toBeLessThan(life.compiler!.first);
  }
}, 240_000);

test("a file outside the root that a test imports or references is in the digest", async () => {
  const { root, outer } = await nested();
  await writeFile(join(outer, "shared.ts"), "export const shared: number = 1;\n");
  await writeFile(join(outer, "shared-types.d.ts"), "declare const sharedGlobal: number;\n");
  await writeFile(
    join(root, "tests/extra.ts"),
    [
      '/// <reference path="../../shared-types.d.ts" />',
      'import { shared } from "../../shared";',
      "export const extra: number = shared + sharedGlobal;",
      "",
    ].join("\n"),
  );
  await check(root);
  await check(root);
  expect((await check(root)).names).not.toContain("compiler.typecheck");
  await writeFile(join(outer, "shared.ts"), 'export const shared: string = "text";\n');
  const imported = await check(root);
  expect(imported.names).toContain("compiler.typecheck");
  expect(imported.code).not.toBe(0);
  await writeFile(join(outer, "shared.ts"), "export const shared: number = 1;\n");
  await check(root);
  await writeFile(join(outer, "shared-types.d.ts"), "declare const sharedGlobal: string;\n");
  const referenced = await check(root);
  expect(referenced.names).toContain("compiler.typecheck");
  expect(referenced.code).not.toBe(0);
}, 240_000);
