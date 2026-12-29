/** Why `relkit start` does not serve: one server per reason, from the build that is run as it is. */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "../../src/runtime/index.js";
import { runStart, startProject, type StartOptions } from "../../src/commands/start.js";
import { createServerOutput, keepServerLine } from "../../src/commands/start-output.js";
import { nativeStartFixture } from "../start-doctor/native-fixture.js";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

/** A server that answers its health checks, with a statement of the test. */
const serving = (statement: string) =>
  `Bun.serve({ hostname: "127.0.0.1", port: Number(process.env.PORT), fetch: () => Response.json({}) });\n${statement}\n`;

/** One JSON line, as a production server logs a failure. */
const record = (failure: object, more: object = {}) =>
  `console.log(${JSON.stringify(
    JSON.stringify({
      version: 2,
      signal: "log",
      timestamp: "2026-01-01T00:00:00.000Z",
      level: "error",
      component: "runtime.provider",
      message: "Provider startup failed",
      fields: { failure, ...more },
    }),
  )});`;

async function options(server: string, more: StartOptions = {}): Promise<StartOptions> {
  const root = await mkdtemp(join(tmpdir(), "relkit-start-failure-"));
  roots.push(root);
  await nativeStartFixture(root, server);

  return { projectRoot: root, port: 0, healthTimeoutMs: 5_000, stopTimeoutMs: 500, ...more };
}

const MISSING = {
  code: "RELKIT_ENVIRONMENT_INVALID",
  message: "API_KEY is not set.",
  severity: "error",
};

test("a server that exits before it is ready fails with the error it logged", async () => {
  const start = await options(`${record(MISSING)}\nprocess.exit(1);`);

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_ENVIRONMENT_INVALID",
    exitCode: 1,
    failure: { message: "API_KEY is not set.", outcome: "The server did not start." },
  });
});

test("an error the server did not log is one of the application, with the end of its output", async () => {
  const start = await options('throw new Error("no luck password=hunter22");');

  const failure = await runStart(start).then(
    () => undefined,
    (error) => error.failure,
  );

  expect(failure).toMatchObject({
    code: "RELKIT_APP_START_FAILED",
    message: "The server exited with code 1 before it was ready.",
    output: { source: "your application", text: expect.stringContaining("no luck") },
  });
  expect(failure.where).toBeUndefined();
  expect(JSON.stringify(failure)).not.toContain("hunter22");
});

test("an error of the cleanup does not replace the one that stopped the start", async () => {
  const cleanup = { code: "RELKIT_UNEXPECTED_DEFECT", message: "stuck", severity: "error" };
  const start = await options(
    `${record(MISSING)}\n${record(cleanup, { cleanup: true })}\nprocess.exit(1);`,
  );

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_ENVIRONMENT_INVALID",
    failure: { output: { text: expect.stringContaining("stuck") } },
  });
});

test("a signal that ends the server before it is ready is noticed at once", async () => {
  const start = await options('process.kill(process.pid, "SIGKILL");');

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_APP_START_FAILED",
    message: "The server was stopped by SIGKILL before it was ready.",
  });
});

test("a server that answers and is not ready is not called unreachable", async () => {
  const start = await options(
    'await Bun.sleep(300);\nBun.serve({ hostname: "127.0.0.1", port: Number(process.env.PORT), fetch: () => new Response(null, { status: 503 }) });',
    { healthTimeoutMs: 1_500 },
  );

  const failure = await runStart(start).then(
    () => undefined,
    (error) => error.failure,
  );

  expect(failure).toMatchObject({ code: "RELKIT_START_NOT_READY" });
  expect(failure.causes).toBeUndefined();
});

test("a server that does not become ready names the failures it logged", async () => {
  const start = await options(
    `Bun.serve({ hostname: "127.0.0.1", port: Number(process.env.PORT), fetch: () => new Response(null, { status: 503 }) });\n${record(MISSING)}`,
    { healthTimeoutMs: 1_000 },
  );

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_START_NOT_READY",
    message: "The server did not become ready within 1 seconds.",
    failure: { causes: [MISSING] },
  });
});

test("a server that ends while it serves fails the command with its own status", async () => {
  const start = await options(
    serving('setTimeout(() => { console.error("the queue is gone"); process.exit(7); }, 500);'),
  );

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_APP_EXITED",
    exitCode: 7,
    message: "The server exited with code 7 while it was serving.",
    failure: { output: { text: "the queue is gone" } },
  });
});

test("a server that a signal ended names the signal", async () => {
  const start = await options(
    serving('setTimeout(() => process.kill(process.pid, "SIGKILL"), 500);'),
  );

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_APP_EXITED",
    exitCode: 137,
    message: "The server was stopped by SIGKILL while it was serving.",
  });
});

test("a busy port is found before the server starts", async () => {
  const listener = createServer();
  const port = await new Promise<number>((resolve) => {
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      resolve(typeof address === "object" && address !== null ? address.port : 0);
    });
  });
  const start = await options(serving(""), { port });

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_PORT_IN_USE",
    message: expect.stringContaining(`Port ${port}`),
  });
  listener.close();
});

test("an address this machine does not have is named before the server starts", async () => {
  const start = await options(serving(""), { environment: { RELKIT_HOSTNAME: "192.0.2.1" } });

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_PORT_UNAVAILABLE",
    failure: {
      found: "EADDRNOTAVAIL",
      fix: { text: expect.stringContaining("RELKIT_HOSTNAME") },
    },
  });
});

test("blank lines do not fill the memory", () => {
  const output = createServerOutput(false);
  for (let line = 0; line < 100_000; line += 1) {
    keepServerLine(output, "");
  }

  expect(output.lines.length).toBeLessThan(70_000);
});

test("a runtime that is not installed is named, with the build for the other one", async () => {
  const start = await options(serving(""), {
    spawn: (_command, spawnOptions) =>
      runtime.processes.spawn(["relkit-no-such-runtime"], spawnOptions),
  });

  await expect(runStart(start)).rejects.toMatchObject({
    code: "RELKIT_START_RUNTIME_MISSING",
    failure: { fix: { command: expect.stringMatching(/^relkit build --runtime (?:bun|node)$/u) } },
  });
});

test("a time limit out of range names the option and the value", async () => {
  const start = await options(serving(""));

  await expect(runStart({ ...start, healthTimeoutMs: 0 })).rejects.toMatchObject({
    code: "RELKIT_START_OPTION_INVALID",
    failure: { found: "0" },
  });
  await expect(runStart({ ...start, stopTimeoutMs: -1 })).rejects.toMatchObject({
    code: "RELKIT_START_OPTION_INVALID",
    failure: { found: "-1" },
  });
  await expect(runStart({ ...start, port: 70_000 })).rejects.toMatchObject({
    code: "RELKIT_PORT_INVALID",
    failure: { found: "70000" },
  });
});

test("a process the server left behind that holds its output stops the wait with a code", async () => {
  const server = await startProject(
    await options(
      serving(
        'Bun.spawn(["sleep", "8"], { stdout: "inherit", stderr: "inherit" });\nprocess.on("SIGTERM", () => process.exit(0));',
      ),
    ),
  );

  await expect(server.stop()).rejects.toMatchObject({ code: "RELKIT_START_STOP_TIMEOUT" });
}, 20_000);
