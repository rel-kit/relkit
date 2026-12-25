/**
 * `relkit start` stops its server as a host does it: SIGTERM to the command alone, or Ctrl+C, which
 * a terminal sends to the command and its server at once. Either way a push that is being sent gets
 * the server's own drain timeout to end (Labs, design D8), and a server without one stops at once.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { join } from "node:path";
import { DIALECTS } from "./imported-service-dialects.ts";
import { PUSH_FILES } from "./notifications-push-app.ts";
import { eventually, startPushStub, type PushStub } from "./notifications-push-stub.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";

const CLI = join(import.meta.dir, "../../packages/cli/src/bin.ts");
/** Longer than the second after which the command used to kill its server. */
const CALL_MS = 2_000;

let stub: PushStub;
/** It stores and reads, and delivers nothing itself. */
let api: NotificationsServer;
beforeAll(async () => {
  stub = startPushStub();
  api = await notificationsServer(
    DIALECTS.find(({ name }) => name === "sqlite")!,
    {
      files: PUSH_FILES,
      env: { ...stub.env, RELKIT_WORKER_ROLE: "api" },
    },
  );
}, 300_000);
afterAll(async () => {
  await api?.stop();
  stub?.stop();
});

/** Runs the command in a process group of its own, as a terminal does. */
async function startCommand() {
  const command = Bun.spawn([process.execPath, CLI, "start", "--port", "0"], {
    cwd: api.root,
    env: {
      ...process.env,
      NODE_ENV: "production",
      ...api.environment,
      RELKIT_WORKER_ROLE: "worker",
    },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    detached: true,
  });
  let output = "";
  for (const stream of [command.stdout, command.stderr])
    void (async () => {
      const decoder = new TextDecoder();
      for await (const chunk of stream) output += decoder.decode(chunk);
    })();
  await eventually(
    () => output,
    (text) => text.includes("Server ready"),
    30,
  );
  return command;
}

test.each([
  ["SIGTERM", "the command", 143],
  ["SIGINT", "the command and its server", 130],
] as const)(
  "%s to %s waits for the push that is being sent",
  async (signal, receiver, code) => {
    const command = await startCommand();
    stub.answerWith(async () => {
      await Bun.sleep(CALL_MS);
      return { status: "accepted" };
    });
    await api.request("ada", "POST", "/place", { name: "herald", to: [signal] });
    await eventually(
      () => stub.calls.length,
      (calls) => calls === 1,
    );

    process.kill(receiver === "the command" ? command.pid : -command.pid, signal);
    expect(await command.exited).toBe(code);
    const rows = await api.query(
      `select state, attempts from alerts_deliveries where user_id = '${signal}'`,
    );
    expect(rows).toEqual([{ state: "sent", attempts: 1 }]);
  },
  60_000,
);

test("a server that sends nothing stops at once", async () => {
  const command = await startCommand();
  const asked = performance.now();
  command.kill("SIGTERM");
  expect(await command.exited).toBe(143);
  expect(performance.now() - asked).toBeLessThan(CALL_MS);
}, 60_000);
