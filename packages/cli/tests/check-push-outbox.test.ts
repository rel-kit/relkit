/**
 * An application with a notification that pushes gets one line at `relkit check`: pushes go to the
 * local outbox and are not sent, and `--send-push` is named. It is information and fails nothing.
 * `relkit dev --send-push` without a push entry fails before the server starts.
 * `tests/integration/notifications-dev-outbox.test.ts` runs the same application under `relkit dev`.
 */
import { expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { runCli } from "../src/main.js";
import { parseProjectArgs } from "../src/commands/project-args.js";
import { outboxDiagnostics } from "../src/commands/outbox-note.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../tests/fixtures/cli/commands-core-fixture.js";
import {
  PUSH_CONFIG,
  PUSH_PACKAGE,
} from "../../../tests/integration/notifications-push-adapters.js";

registerCommandCleanup();

const CODE = "RELKIT_PUSH_LOCAL_OUTBOX";
const STORED = "pushes go to the local outbox and are not sent; relkit dev --send-push";

/** The application of the notifications fixture, with the push entries of the tests or none. */
async function application(entries: boolean): Promise<string> {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  if (!entries) return root;
  for (const [path, text] of Object.entries({ ...PUSH_PACKAGE, "relkit.config.ts": PUSH_CONFIG })) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

async function run(...args: string[]) {
  const lines: string[] = [];
  const io = {
    stdout: (line: string) => lines.push(line),
    stderr: (line: string) => lines.push(line),
  };
  const code = await runCli(args, { io, installSignalHandlers: false });
  return { code, text: lines.join("\n") };
}

test("check passes with the line, its code and the next step for a push without an entry", async () => {
  const { code, text } = await run("check", "--project-root", await application(false));
  expect(code, text).toBe(0);
  expect(text).toContain(CODE);
  expect(text).toContain(`${STORED} needs a push entry in providers`);
  expect(text).toContain("providers: { push: { default: fcm() } }");
  expect(text).toContain("relkit-push-local-outbox");
}, 60_000);

test("the line names the entries that --send-push would use", async () => {
  const { code, text } = await run("check", "--project-root", await application(true));
  expect(code, text).toBe(0);
  expect(text).toContain(
    `${STORED} sends them through providers.push.default, providers.push.plain, providers.push.users`,
  );
}, 60_000);

test("each outbox names its entries in their category, and a flat entry by its key alone", () => {
  const graph = JSON.stringify({
    nodes: [
      { kind: "email", id: "orders.receipt" },
      { kind: "notification", id: "orders.placed", channels: ["push"] },
      { kind: "provider", capability: "email", profile: "marketing" },
      { kind: "provider", capability: "email", profile: "email" },
      { kind: "provider", capability: "push", profile: "default" },
    ],
  });
  const [emails, pushes] = outboxDiagnostics(graph);
  expect(emails?.message).toEndWith("through providers.email, providers.email.marketing");
  expect(pushes?.message).toEndWith("through providers.push.default");
});

test("a notification without push, and a production check, print no line", () => {
  const graph = (channels: string[]) =>
    JSON.stringify({ nodes: [{ kind: "notification", id: "orders.placed", channels }] });
  expect(outboxDiagnostics(graph(["inbox"]))).toEqual([]);
  expect(outboxDiagnostics(graph(["inbox", "push"]), "production")).toEqual([]);
  expect(outboxDiagnostics(graph(["push"])).map(({ code, severity }) => [code, severity])).toEqual([
    [CODE, "info"],
  ]);
});

test("--send-push without a push entry fails before start and names providers", async () => {
  const root = await application(false);
  const { code, text } = await run("dev", "--project-root", root, "--send-push");
  expect(code).not.toBe(0);
  expect(text).toContain("RELKIT_DEV_SEND_PUSH_NO_ENTRY");
  expect(text).toContain("providers: { push: { default: fcm() } }");
}, 60_000);

test("only relkit dev takes the flag, and its help lists it", () => {
  expect(parseProjectArgs(["--send-push"], "dev")).toMatchObject({ sendPush: true });
  expect(() => parseProjectArgs(["--send-push"], "start")).toThrow("--send-push");
  const bin = resolve(import.meta.dir, "../src/bin.ts");
  const help = Bun.spawnSync(["bun", bin, "dev", "--help"]);
  expect(help.stdout.toString()).toContain(
    "Send pushes through the push entry in providers instead of the local outbox",
  );
});
