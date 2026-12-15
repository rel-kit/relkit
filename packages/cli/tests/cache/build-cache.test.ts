/**
 * `relkit build` through the cache, in this process (design D11). A second build of an unchanged
 * project runs no check, compiler or bundler, says it is up to date and leaves the output byte for
 * byte; a hand-edited output file makes it run and restores the file; `--no-cache` runs
 * everything and the next plain build is up to date. A build type-checks and bundles at the same
 * time; a type error discards the stage and keeps the previous output; a build interrupted while
 * it type-checks leaves no stage directory and no compiler process. A changed file under
 * `public/`, which the build copies, makes it run. A development result is never the production
 * check.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { chmod, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCli } from "../../src/main.js";
import { buildProject } from "../../src/commands/build.js";
import { sampleProcesses } from "./process-sampler.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  },
  include: ["src/**/*.ts", "relkit.config.ts"],
});

/** One stage of a `--timings=json` document. */
interface Stage {
  readonly name: string;
  readonly start: number;
  readonly duration: number;
}

/** Copies the minimal fixture with a `tsconfig.json`, so the build runs the compiler. */
async function project() {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(root, "tsconfig.json"), TSCONFIG);
  return root;
}

/**
 * Runs one CLI command with `--timings=json`.
 * @param args - Command and arguments.
 * @returns Exit status, standard output and the stages that ran.
 */
async function timed(args: readonly string[]) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await runCli([...args, "--timings=json"], {
    io: { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) },
    installSignalHandlers: false,
  });
  const document = stderr.find((line) => line.startsWith('\n{"timings"'));
  const { timings } = JSON.parse(document!.trim()) as {
    readonly timings: { readonly stages: readonly Stage[] };
  };
  return {
    code,
    stdout: stdout.join("\n"),
    stages: timings.stages,
    names: timings.stages.map(({ name }) => name),
  };
}

/**
 * Reads every file of the build output.
 * @param root - Project root.
 * @returns Relative path to content.
 */
async function output(root: string): Promise<ReadonlyMap<string, string>> {
  const directory = join(root, ".relkit/build");
  const files = await readdir(directory, { recursive: true, withFileTypes: true });
  const entries = await Promise.all(
    files
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const path = join(entry.parentPath, entry.name);
        return [path.slice(directory.length + 1), await readFile(path, "utf8")] as const;
      }),
  );
  return new Map(entries);
}

const build = (root: string, extra: readonly string[] = []) =>
  timed(["build", "--project-root", root, ...extra]);

test("a second build runs no check, compiler or bundler and changes nothing", async () => {
  const root = await project();
  const first = await build(root);
  expect(first.code).toBe(0);
  const before = await output(root);
  const second = await build(root);
  expect(second.code).toBe(0);
  expect(second.stdout).toContain("Build is up to date");
  for (const stage of ["project.check", "compiler.typecheck", "build.bundleServer"])
    expect(second.names).not.toContain(stage);
  expect(await output(root)).toEqual(before);
}, 180_000);

test("a hand-edited output file makes the build run and restores it", async () => {
  const root = await project();
  await build(root);
  const before = await output(root);
  const manifest = join(root, ".relkit/build/manifest.json");
  await writeFile(manifest, "{}\n");
  const again = await build(root);
  expect(again.code).toBe(0);
  expect(again.stdout).not.toContain("Build is up to date");
  expect(again.names).toContain("build.bundleServer");
  expect(await output(root)).toEqual(before);
}, 180_000);

test("--no-cache runs everything and the next build is up to date", async () => {
  const root = await project();
  await build(root);
  const cold = await build(root, ["--no-cache"]);
  expect(cold.code).toBe(0);
  for (const stage of ["project.evaluate", "compiler.typecheck", "build.bundleServer"])
    expect(cold.names).toContain(stage);
  expect((await build(root)).stdout).toContain("Build is up to date");
}, 180_000);

test("the type-check and the bundler are in flight together", async () => {
  const root = await project();
  const { code, stages } = await build(root);
  expect(code).toBe(0);
  const typecheck = stages.find(({ name }) => name === "compiler.typecheck")!;
  const bundle = stages.find(({ name }) => name === "build.bundleServer")!;
  expect(typecheck.start).toBeLessThan(bundle.start + bundle.duration);
  expect(bundle.start).toBeLessThan(typecheck.start + typecheck.duration);
}, 180_000);

test("a type error with a successful bundle keeps the previous build", async () => {
  const root = await project();
  await build(root);
  const before = await output(root);
  // A helper no descriptor imports: the check passes, only the compiler finds the error.
  await writeFile(join(root, "src/hello/broken.ts"), 'export const broken: number = "text";\n');
  const failed = await build(root);
  expect(failed.code).not.toBe(0);
  expect(failed.names).toContain("build.bundleServer");
  expect(await output(root)).toEqual(before);
  expect(
    (await readdir(join(root, ".relkit"))).filter((name) => name.startsWith(".relkit-build-")),
  ).toEqual([]);
}, 180_000);

test("a build interrupted while it type-checks leaves no stage directory and no compiler", async () => {
  const root = await project();
  await mkdir(join(root, ".relkit"), { recursive: true });
  // A stand-in `tsgo` that, like TypeScript 7's launcher, starts the compiler as a child of its
  // own and does not forward signals to it; neither ever finishes.
  await mkdir(join(root, "node_modules/.bin"), { recursive: true });
  const tsgo = join(root, "node_modules/.bin/tsgo");
  await writeFile(
    tsgo,
    [
      "#!/usr/bin/env node",
      'const { spawn } = require("node:child_process");',
      `spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", ${JSON.stringify(root)}], { stdio: "ignore" });`,
      'process.on("SIGTERM", () => process.exit(0));',
      "setInterval(() => {}, 1000);",
      "",
    ].join("\n"),
  );
  await chmod(tsgo, 0o755);
  const controller = new AbortController();
  const sampler = sampleProcesses(root);
  const stages = async () =>
    (await readdir(join(root, ".relkit"))).filter((name) => name.startsWith(".relkit-build-"));
  const watching = (async () => {
    while (!controller.signal.aborted) {
      // Both the launcher and its compiler run.
      if (sampler.compilers().length > 1 && (await stages()).length > 0) controller.abort();
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  })();
  await buildProject({ projectRoot: root, signal: controller.signal }).catch(() => undefined);
  await watching;
  const survivors = sampler.compilers();
  await sampler.stop();
  expect(controller.signal.aborted).toBe(true);
  expect(survivors).toEqual([]);
  expect(await stages()).toEqual([]);
  expect(existsSync(join(root, ".relkit/build"))).toBe(false);
}, 180_000);

test("a changed file under public/ makes the build run and copies it", async () => {
  const root = await project();
  await mkdir(join(root, "public"));
  await writeFile(join(root, "public/style.css"), "body { color: black; }\n");
  await build(root);
  expect((await build(root)).stdout).toContain("Build is up to date");
  await writeFile(join(root, "public/style.css"), "body { color: white; }\n");
  const again = await build(root);
  expect(again.stdout).not.toContain("Build is up to date");
  expect(await readFile(join(root, ".relkit/build/public/style.css"), "utf8")).toBe(
    "body { color: white; }\n",
  );
}, 180_000);

test("a development result is not used as the production check", async () => {
  const root = await project();
  expect((await timed(["dev", "--prepare", "--project-root", root])).code).toBe(0);
  const built = await build(root);
  expect(built.code).toBe(0);
  expect(built.names).toContain("project.evaluate");
}, 180_000);
