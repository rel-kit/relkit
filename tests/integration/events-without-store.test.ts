/**
 * An application with no `database` publishes events and runs their ephemeral functions in process;
 * an event with no durable function needs no store; a durable function is never downgraded, and
 * `relkit check`, `relkit build` and `relkit dev` stop with `RELKIT_APP_STORE_REQUIRED`.
 */
import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { startProject } from "../../packages/cli/src/commands/start.ts";
import { roots, waitForFile } from "../container/lifecycle.fixture.ts";
import { eventProject } from "./events-without-store.fixture.ts";

const CLI = join(import.meta.dir, "../../packages/cli/src/bin.ts");

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/**
 * Starts the built project and places one order.
 * @param root - Built project.
 * @param consumed - Whether to wait for the consumer to write its file.
 * @returns The response body and the file the consumer writes.
 */
async function placeOrder(
  root: string,
  consumed: boolean,
): Promise<{ body: unknown; file: string }> {
  const file = join(root, "event-proof.txt");
  const started = await startProject({
    projectRoot: root,
    port: 0,
    healthTimeoutMs: 10_000,
    environment: { NODE_ENV: "production", RELKIT_TEST_EVENT_FILE: file },
  });
  try {
    const response = await fetch(`http://127.0.0.1:${started.port}/orders`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: `http://127.0.0.1:${started.port}` },
      body: JSON.stringify({ orderId: "order-1" }),
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    if (consumed) await waitForFile(file);
    return { body, file };
  } finally {
    await started.stop();
  }
}

test("an app with no database publishes an event and runs its ephemeral function", async () => {
  const root = await eventProject("ephemeral");
  const built = await buildProject({ projectRoot: root });
  expect(built.diagnostics).toEqual([]);
  expect(built.ok).toBe(true);
  const graph = await readFile(join(root, ".relkit/build/application.graph.json"), "utf8");
  expect(graph).not.toContain('"capability":"event"');
  const { body, file } = await placeOrder(root, true);
  expect(body).toEqual({ accepted: true });
  expect(await readFile(file, "utf8")).toBe("order-1\n");
}, 120_000);

test("an event with no durable function needs no store", async () => {
  const root = await eventProject("none");
  const built = await buildProject({ projectRoot: root });
  expect(built.diagnostics).toEqual([]);
  expect(built.ok).toBe(true);
  expect((await placeOrder(root, false)).body).toEqual({ accepted: true });
}, 120_000);

test("a durable function without a Postgres database stops check, build and dev", async () => {
  const root = await eventProject("durable");
  const built = await buildProject({ projectRoot: root });
  expect(built.ok).toBe(false);
  expect(built.diagnostics).toContainEqual(
    expect.objectContaining({
      code: "RELKIT_APP_STORE_REQUIRED",
      message: expect.stringContaining('event function "orders.record" is durable'),
    }),
  );
  for (const command of ["check", "dev"]) {
    const result = spawnSync(process.execPath, [CLI, command, "--project-root", root], {
      encoding: "utf8",
      timeout: 60_000,
    });
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain("RELKIT_APP_STORE_REQUIRED");
  }
}, 180_000);
