/** Runs the complete local test layers serially, preserving fail-fast behavior. */
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const firstLayers = [
  "test:jobs:quality",
  "test:e2e",
  "test:jobs:matrix",
  "test:types",
  "test:unit",
  "test:compiler",
  "test:contracts",
  "test:integration",
  "test:runtime-rpc",
  "test:inspector",
  "test:container",
  "test:security",
  "test:examples",
] as const;
const finalLayers = ["test:packages", "test:generator"] as const;

/** Runs every distinct local test layer with bounded concurrency. */
export async function runAllTests(environment: NodeJS.ProcessEnv = process.env): Promise<void> {
  const startedAt = performance.now();
  try {
    await runScript("build", environment);
    await runScript("test:docs", environment);
    await runScript("test:restart", environment);
    await runLayers(firstLayers, environment);
    for (const script of finalLayers) await runScript(script, environment);
  } finally {
    console.log(`Test suite elapsed: ${((performance.now() - startedAt) / 1000).toFixed(1)}s`);
  }
}

async function runLayers(
  scripts: readonly string[],
  environment: NodeJS.ProcessEnv,
): Promise<void> {
  let next = 0;
  let failure: Error | undefined;
  const workers = Array.from({ length: Math.min(1, scripts.length) }, async () => {
    while (failure === undefined && next < scripts.length) {
      const script = scripts[next++]!;
      try {
        await runScript(script, environment);
      } catch (error) {
        if (failure !== undefined) return;
        failure = error instanceof Error ? error : new Error(String(error));
      }
    }
  });
  await Promise.all(workers);
  if (failure !== undefined) throw failure;
}

async function runScript(script: string, environment: NodeJS.ProcessEnv): Promise<void> {
  console.log(`\n▶ ${script}`);
  const startedAt = performance.now();
  const child = Bun.spawn([process.execPath, "run", script], {
    cwd: root,
    env: environment,
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await child.exited;
  console.log(`◀ ${script}: ${((performance.now() - startedAt) / 1000).toFixed(1)}s`);
  if (exitCode !== 0) throw new Error(`${script} failed with exit code ${exitCode}.`);
}

if (import.meta.main) {
  try {
    await runAllTests();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
