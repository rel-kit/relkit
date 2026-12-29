/**
 * What `relkit dev` says when the application's process ends or stays silent before it is ready:
 * the error of the application first, then the end of what it printed, then the outcome.
 */
import { Cause, Effect, Exit } from "effect";
import { expect, test } from "vitest";
import { failOnCandidateExit } from "../../src/commands/dev-activation-exit.js";
import { activationFailure } from "../../src/commands/dev-activation-failure.js";
import type { DevActivationAttempt } from "../../src/commands/dev-activation.types.js";
import {
  createHeldOutput,
  logCandidateEvent,
  releaseHeldOutput,
} from "../../src/commands/dev-held-output.js";
import type { DevLogEvent } from "../../src/commands/dev.types.js";
import { toFailure } from "../../src/main-support.js";
import { keepCandidateFailure } from "../../src/supervisor/candidate-failure.js";
import type { StartedCandidate } from "../../src/supervisor/index.js";
import { CandidateVerificationError } from "../../src/supervisor/verification-error.js";

const DETAIL = 'provider.bucket.local connection field "bucketName" is required';
const RECORD = `\u001e${JSON.stringify({
  version: 2,
  signal: "log",
  timestamp: "2026-12-29T00:00:00.000Z",
  level: "error",
  component: "runtime.provider",
  message: "Provider startup failed",
  // The worker's detail repeats the code, as the provider registry's message does.
  fields: {
    code: "RELKIT_PROVIDER_CONFIGURATION_INVALID",
    detail: `RELKIT_PROVIDER_CONFIGURATION_INVALID: ${DETAIL}`,
  },
})}`;

/** @returns An attempt whose process printed the blocks, and the events that reached the log. */
function attemptOf(blocks: readonly string[], initial = true) {
  const output = createHeldOutput();
  const logged: DevLogEvent[] = [];
  for (const block of blocks) {
    logCandidateEvent(output, (event) => logged.push(event), {
      level: "info",
      event: "candidate.startup-output",
      fields: { stream: "stdout", output: block },
    });
  }

  const attempt = {
    signal: new AbortController().signal,
    output,
    initial,
    session: { projectRoot: "/project", options: {} },
  } as unknown as DevActivationAttempt;

  return { attempt, logged };
}

/** Runs the exit watch of a process that ended. @returns What the watch failed with. */
async function exitOf(attempt: DevActivationAttempt, exitCode: number, message?: object) {
  const subprocess = {};
  if (message !== undefined) {
    keepCandidateFailure(subprocess, message);
  }

  const candidate = {
    exited: Promise.resolve(exitCode),
    output: Promise.resolve({ stdout: "", stderr: "", truncated: false }),
    process: subprocess,
  } as unknown as StartedCandidate;
  const exit = await Effect.runPromiseExit(failOnCandidateExit(attempt, candidate));
  if (!Exit.isFailure(exit)) {
    throw new Error("The exit watch did not fail.");
  }

  return Cause.squash(exit.cause);
}

test("the error the application reported comes first, then its output, then the outcome", async () => {
  const { attempt, logged } = attemptOf(["reading the key"]);
  const where = { file: "src/key.ts", line: 3 };
  const failure = {
    code: "RELKIT_APP_START_FAILED",
    message: "No key.",
    severity: "error",
    where,
  };
  const thrown = await exitOf(attempt, 1, { relkitApplicationFailure: { failure } });

  expect(activationFailure(attempt, thrown)).toMatchObject({
    code: "RELKIT_APP_START_FAILED",
    message: "No key.",
    where,
    output: { source: "your application", text: "reading the key" },
    outcome: "The application did not start.",
  });
  releaseHeldOutput(attempt.output, (event) => logged.push(event));
  expect(logged).toEqual([]);
});

test("without a report, the coded failure the application logged is the error", async () => {
  const { attempt } = attemptOf(["x".repeat(8_192), `noise\n${RECORD}`]);
  const failure = activationFailure(attempt, await exitOf(attempt, 0));

  expect(failure.code).toBe("RELKIT_PROVIDER_CONFIGURATION_INVALID");
  expect(failure.message).toBe(DETAIL);
  expect(failure.output?.text).toMatch(/noise$/u);
});

test("an exit without any error names its code, and is not a bug of RelKit", async () => {
  const { attempt } = attemptOf(["starting"]);
  const failure = activationFailure(attempt, await exitOf(attempt, 0));

  expect(failure.code).toBe("RELKIT_APP_START_FAILED");
  expect(failure.message).toBe("The application exited with code 0 before it was ready.");
});

test("an application that exits with code 0 before it is ready still fails the command", async () => {
  const { attempt } = attemptOf(["starting"]);
  const failure = toFailure(await exitOf(attempt, 0), new AbortController().signal);

  expect(failure.exitCode).toBe(1);
});

test("output beyond 64 KiB is logged, and the failure shows only its end", async () => {
  const blocks = Array.from({ length: 100 }, (_, index) => `${index} ${"x".repeat(1_000)}`);
  const { attempt, logged } = attemptOf(blocks);
  const failure = activationFailure(attempt, await exitOf(attempt, 1));
  const lines = failure.output?.text.split("\n") ?? [];

  expect(logged).toHaveLength(100);
  expect(lines.length).toBeLessThanOrEqual(20);
  expect(lines.at(-1)).toMatch(/^99 x/u);
});

test("a readiness timeout carries the last error of its checks", () => {
  const { attempt } = attemptOf(["waiting for the queue"], false);
  const refused = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:4000"), {
    code: "ECONNREFUSED",
    syscall: "connect",
    address: "127.0.0.1",
    port: 4000,
  });
  const timeout = new CandidateVerificationError("RELKIT_CANDIDATE_HEALTH_TIMEOUT", "Not ready.", {
    cause: refused,
  });
  const failure = activationFailure(attempt, timeout);

  expect(failure.causes?.[0]?.code).toBe("RELKIT_CONNECTION_FAILED");
  expect(failure.fix?.text).toContain("startup code that waits");
  expect(failure.output?.text).toBe("waiting for the queue");
  expect(failure.outcome).toBeUndefined();
});
