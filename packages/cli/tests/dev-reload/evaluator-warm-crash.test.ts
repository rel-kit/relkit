/** A warm evaluator that dies says its exit status and shows what the application printed. */
import { expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ConfigProvider, Effect } from "effect";
import { evaluateCandidates } from "../../src/compiler/discovery/evaluator.js";
import type { EvaluatorFailure } from "../../src/compiler/discovery/evaluator-protocol.types.js";
import { createWarmEvaluator } from "../../src/compiler/discovery/evaluator-warm.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const FILE = "src/hello/functions/hello.function.ts";

/** Evaluates the file once for each source, in one warm child, and returns the last failure. */
async function lastFailure(sources: readonly string[], timeoutMs = 20_000) {
  const projectRoot = await copyProject("tests/compiler/fixtures/valid-minimal");
  const evaluator = createWarmEvaluator();
  const evaluate = (generation: number) =>
    evaluator
      .evaluate(
        { projectRoot, candidates: [FILE], generationId: `g${generation}`, timeoutMs },
        generation === 0 ? [] : [FILE],
      )
      .pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnvRecord(process.env, { preserveEmptyStrings: true }),
        ),
      );
  try {
    let failure: EvaluatorFailure | undefined;
    for (const [generation, source] of sources.entries()) {
      await writeFile(join(projectRoot, FILE), source);
      const { response } = await Effect.runPromise(evaluate(generation));
      failure = response.failures[0];
    }
    return failure;
  } finally {
    evaluator.close();
  }
}

test("a crash keeps the exit status and what a native module wrote", async () => {
  const failure = await lastFailure([
    `import { writeSync } from "node:fs";
writeSync(2, "native crash report\\n");
process.kill(process.pid, "SIGKILL");
`,
  ]);

  expect(failure).toMatchObject({
    code: "RELKIT_EVALUATOR_PROCESS_FAILED",
    message: "The evaluator exited with code 137.",
    exitCode: 137,
    stdout: "native crash report\n",
  });
}, 30_000);

test("an application that logs and exits keeps its last words", async () => {
  const failure = await lastFailure([
    'console.error("FATAL: DATABASE_URL is missing");\nprocess.exit(3);\n',
  ]);

  expect(failure).toMatchObject({ exitCode: 3, stdout: "FATAL: DATABASE_URL is missing\n" });
}, 30_000);

test("a load that hangs keeps what it printed before", async () => {
  const failure = await lastFailure(
    [
      'console.log("connecting to db");\nsetInterval(() => {}, 1000);\nawait new Promise(() => {});\n',
    ],
    3_000,
  );

  expect(failure).toMatchObject({
    code: "RELKIT_EVALUATOR_TIMEOUT",
    stdout: "connecting to db\n",
  });
}, 30_000);

test("a crash does not repeat the output of an earlier save", async () => {
  const failure = await lastFailure([
    'import { writeSync } from "node:fs";\nwriteSync(2, "old warning\\n");\nexport {};\n',
    'process.kill(process.pid, "SIGKILL");\n',
  ]);

  expect(failure?.exitCode).toBe(137);
  expect(failure?.stdout).toBeUndefined();
}, 30_000);

test("the one-shot evaluator keeps the last words too", async () => {
  const projectRoot = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(projectRoot, FILE), 'console.log("last words");\nprocess.exit(3);\n');
  const response = await evaluateCandidates({ projectRoot, candidates: [FILE] });

  expect(response.failures[0]).toMatchObject({ exitCode: 3, stderr: "last words\n" });
}, 30_000);
