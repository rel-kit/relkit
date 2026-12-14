/** Discovers package-owned suites and runs each native runner cohort sequentially with one worker. */
import { relative, resolve } from "node:path";
import { workspacePackageDirectories } from "./workspace-packages.js";

const root = resolve(import.meta.dir, "..");

/** Discovers every authored package suite without duplicate paths or generated output.
 * @param repositoryRoot - Workspace root containing publishable package directories.
 * @returns Deterministically ordered test paths relative to that root.
 */
export function packageTestFiles(repositoryRoot: string): string[] {
  const files = new Set<string>();
  for (const directory of workspacePackageDirectories(repositoryRoot))
    for (const path of new Bun.Glob("**/*.test.ts").scanSync({
      cwd: directory,
      onlyFiles: true,
    })) {
      const normalized = path.replaceAll("\\", "/");
      if (/(^|\/)(dist|node_modules|\.turbo)(\/|$)/.test(normalized)) continue;
      files.add(relative(repositoryRoot, resolve(directory, path)).replaceAll("\\", "/"));
    }
  return [...files].sort();
}

/** Runs unchanged suites with one Vitest worker and their required native runtime.
 * @param environment - Parent configuration; opt-in AWS and Docker probes remain disabled here.
 * @returns After all Vitest and Bun owners settle, rejecting any failed group.
 */
export async function runPackageTests(environment: NodeJS.ProcessEnv = process.env): Promise<void> {
  const files = packageTestFiles(root);
  if (files.length === 0) throw new Error("No package tests were discovered.");
  const sources = await Promise.all(files.map((file) => Bun.file(resolve(root, file)).text()));
  const importsVitest = sources.map((source) =>
    /from ["'](?:vitest|@effect\/vitest)["']/.test(source),
  );
  // `mock.module` replaces a module for the rest of the process, so such a file runs alone.
  const mocksModules = new Set(
    files.filter((_, index) => sources[index]?.includes("mock.module(")),
  );
  const vitestFiles = files.filter((_, index) => importsVitest[index]);
  const generatorVitestFiles = ownedFiles(vitestFiles, "packages/create-relkit/");
  const scaffoldingVitestFiles = ownedFiles(vitestFiles, "packages/cli/tests/scaffolding/");
  const nativeBunFiles = new Set([...generatorVitestFiles, ...scaffoldingVitestFiles]);
  const nodeVitestFiles = vitestFiles.filter((file) => !nativeBunFiles.has(file));
  const compilerProbeFiles = nodeVitestFiles.filter(
    (file) =>
      file.endsWith("/type-probes.test.ts") || file.endsWith("/postgres-declarations.test.ts"),
  );
  const compilerProbes = new Set(compilerProbeFiles);
  const otherNodeVitestFiles = nodeVitestFiles.filter((file) => !compilerProbes.has(file));
  const bunFiles = files.filter((_, index) => !importsVitest[index]);
  const sharedBunFiles = bunFiles.filter((file) => !mocksModules.has(file));
  const cliFiles = sharedBunFiles.filter((file) => file.startsWith("packages/cli/"));
  const otherFiles = sharedBunFiles.filter((file) => !file.startsWith("packages/cli/"));
  console.log(
    `Running ${vitestFiles.length} Vitest (${nativeBunFiles.size} native Bun) and ${bunFiles.length} Bun package test files.`,
  );
  const testEnvironment = {
    ...environment,
    RELKIT_MCP_INSPECTOR_CLI: "0",
    RELKIT_TEST_DOCKER: "0",
  };
  await runBunVitest(
    generatorVitestFiles,
    "packages/create-relkit/vitest.config.ts",
    testEnvironment,
  );
  await runBunVitest(
    scaffoldingVitestFiles,
    "packages/cli/vitest.scaffolding.config.ts",
    testEnvironment,
  );
  await runNodeVitest(
    [...compilerProbeFiles.map((file) => [file]), otherNodeVitestFiles],
    testEnvironment,
  );
  // `bun test` reads a bare argument as a name filter and scans the whole checkout, holding one
  // descriptor per directory it found; that starved the CLI suites' child processes of pipes.
  // A `./` path runs just that file.
  for (const group of [
    cliFiles,
    otherFiles,
    ...bunFiles.filter((file) => mocksModules.has(file)).map((file) => [file]),
  ])
    if (group.length > 0)
      await runTests(
        [process.execPath, "test", "--reporter=dot", ...group.map((file) => `./${file}`)],
        testEnvironment,
      );
}

function ownedFiles(files: readonly string[], owner: string): string[] {
  return files.filter((file) => file.startsWith(owner));
}

async function runBunVitest(
  files: readonly string[],
  config: string,
  environment: NodeJS.ProcessEnv,
): Promise<void> {
  if (files.length === 0) return;
  await runTests(
    [
      process.execPath,
      "x",
      "--bun",
      "vitest",
      "run",
      "--config",
      config,
      "--maxWorkers=1",
      "--disableConsoleIntercept",
      ...files,
    ],
    environment,
  );
}

async function runNodeVitest(
  groups: readonly string[][],
  environment: NodeJS.ProcessEnv,
): Promise<void> {
  // Whole-program compiler probes release their heap before the next suite starts.
  for (const group of groups) {
    if (group.length === 0) continue;
    await runTests(
      [
        process.execPath,
        "x",
        "vitest",
        "run",
        "--maxWorkers=1",
        "--disableConsoleIntercept",
        "--exclude=apps/docs/content/_snippets/**",
        "--exclude=.claude/**",
        ...group,
      ],
      environment,
    );
  }
}

/** Joins a native runner and retains its existing nonzero-exit failure contract.
 * @param command - Pinned executable and complete suite arguments.
 * @param environment - Explicit offline runner environment.
 * @returns After native process exit; no test assertion or deadline is changed.
 */
async function runTests(command: string[], environment: NodeJS.ProcessEnv): Promise<void> {
  const child = Bun.spawn(command, {
    cwd: root,
    env: environment,
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await child.exited;
  if (exitCode !== 0) throw new Error(`Package tests failed with exit code ${exitCode}.`);
}

if (import.meta.main)
  runPackageTests().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
