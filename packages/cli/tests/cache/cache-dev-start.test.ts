/**
 * The cached start of `relkit dev` on a fixture (tasks 4.2, 4.3 and 4.8 of `fast-start-and-build`):
 * the first start fills the cache; the second evaluates no application module, starts no check
 * worker or evaluator before "Ready", loads no configuration in the CLI process, answers as the
 * first did, and serves a save made at readiness; a third start after three files changed while
 * it was stopped serves the changed handler.
 */
import { expect, test } from "bun:test";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";
import { bodyWhen, startDev } from "./dev-start-fixture.js";

registerCommandCleanup();

const HANDLER = "src/hello/functions/hello.function.ts";
// Under `.relkit`, which `relkit dev` does not watch: a write in the project would read as a save.
const EVALUATIONS = ".relkit/config-evaluations.log";

/**
 * Makes the fixture's configuration record each process that evaluates it.
 * @param root - Project root.
 */
async function countConfigEvaluations(root: string): Promise<void> {
  const config = join(root, "relkit.config.ts");
  await mkdir(join(root, ".relkit"), { recursive: true });
  await writeFile(
    config,
    `import { appendFileSync } from "node:fs";\nappendFileSync(new URL("./${EVALUATIONS}", import.meta.url), \`\${process.pid}\\n\`);\n${await readFile(config, "utf8")}`,
  );
}

/**
 * Reads which processes evaluated the configuration, then forgets them.
 * @param root - Project root.
 * @returns One process id per evaluation.
 */
async function takeEvaluations(root: string): Promise<number[]> {
  const path = join(root, EVALUATIONS);
  const text = await readFile(path, "utf8").catch(() => "");
  await writeFile(path, "");
  return text.split("\n").filter(Boolean).map(Number);
}

/**
 * Rewrites the handler's greeting.
 * @param root - Project root.
 * @param greeting - Word before the name.
 */
async function greet(root: string, greeting: string): Promise<void> {
  const path = join(root, HANDLER);
  const text = await readFile(path, "utf8");
  await writeFile(
    path,
    text.replace(/`\w+, \$\{input\.name\}`/u, `\`${greeting}, \${input.name}\``),
  );
}

test("a cached start evaluates nothing before Ready and serves a save made at readiness", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await countConfigEvaluations(root);

  const first = await startDev(root);
  const firstBody = await bodyWhen(first.url, "/hello/ada", (body) => body.includes("Hello"));
  await first.stop();
  expect(first.output()).toMatch(/cache: miss/u);
  // On a miss the configuration is evaluated once outside the server.
  expect(
    (await takeEvaluations(root)).filter((pid) => pid === first.child.pid).length,
  ).toBeLessThanOrEqual(1);

  const second = await startDev(root);
  expect(await bodyWhen(second.url, "/hello/ada", () => true)).toBe(firstBody);
  // A save at the moment of readiness waits for the worker started after it.
  await greet(root, "Hi");
  expect(await bodyWhen(second.url, "/hello/ada", (body) => body.includes("Hi, ada"))).toContain(
    "Hi, ada",
  );
  await second.stop();
  expect(second.output()).toMatch(/cache: hit/u);
  // The table printed at readiness lists no evaluation; the save's own check comes after it.
  const atReady = second.output().slice(second.output().indexOf("timings"));
  // The worker starts after Ready: a process listing races the line, the table does not.
  expect(atReady.slice(0, atReady.indexOf("total"))).not.toMatch(
    /evaluate modules|start the check worker|load the check worker/u,
  );
  expect((await takeEvaluations(root)).filter((pid) => pid === second.child.pid)).toEqual([]);

  // Three files change while nothing runs: the third start misses and serves the new handler.
  await greet(root, "Hey");
  await appendFile(join(root, "src/hello/service.ts"), "\n// changed\n");
  await appendFile(join(root, "src/routes/hello/[name]/route.ts"), "\n// changed\n");
  const third = await startDev(root);
  expect(await bodyWhen(third.url, "/hello/ada", (body) => body.includes("Hey, ada"))).toContain(
    "Hey, ada",
  );
  await third.stop();
  expect(third.output()).toMatch(/cache: miss/u);
}, 300_000);
