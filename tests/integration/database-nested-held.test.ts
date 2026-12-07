/**
 * The generated server gives a nested function call its own hold scope: a nested call that fails
 * rolls back its row and drops its held publish while its caller's commit and send, and a nested
 * call that succeeds hands its publish to its caller, which sends it after the commit.
 */
import { afterEach, expect, test } from "bun:test";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { startProject } from "../../packages/cli/src/commands/start.ts";
import { roots } from "../container/lifecycle.fixture.ts";
import { nestedHeldProject } from "./database-nested-held.fixture.ts";

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/** Reads the published numbers the in-process consumer recorded, waiting for the expected count. */
async function consumed(file: string, count: number): Promise<string[]> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const lines = (await readFile(file, "utf8").catch(() => "")).split("\n").filter(Boolean);
    if (lines.length >= count) return lines.sort();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return (await readFile(file, "utf8").catch(() => "")).split("\n").filter(Boolean).sort();
}

test("a nested call that fails drops its held publish and keeps its caller's", async () => {
  const root = await nestedHeldProject();
  const built = await buildProject({ projectRoot: root });
  expect(built.diagnostics).toEqual([]);
  const path = join(root, "orders.sqlite");
  const database = new Database(path);
  database.run(
    "create table if not exists orders (id integer primary key autoincrement, number text unique not null)",
  );
  database.close();
  const file = join(root, "events.txt");
  const logs: string[] = [];
  const started = await startProject({
    projectRoot: root,
    port: 0,
    healthTimeoutMs: 20_000,
    environment: { NODE_ENV: "production", DATABASE_PATH: path, RELKIT_TEST_EVENT_FILE: file },
    output: {
      stdout: (line: string) => void logs.push(line),
      stderr: (line: string) => void logs.push(line),
    },
  });
  const place = async (body: object) => {
    const response = await fetch(`http://127.0.0.1:${started.port}/orders`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: `http://127.0.0.1:${started.port}` },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  try {
    expect(await place({ number: "A1", audit: "A1-audit", fail: true })).toEqual({
      status: 200,
      body: { audited: false },
    });
    expect(await place({ number: "B1", audit: "B1-audit", fail: false })).toEqual({
      status: 200,
      body: { audited: true },
    });
    // The failed audit's publish never reaches the consumer; the others do, after their commits.
    expect(await consumed(file, 3)).toEqual(["A1", "B1", "B1-audit"]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await consumed(file, 4)).toEqual(["A1", "B1", "B1-audit"]);
  } catch (error) {
    console.error(logs.join("\n"));
    throw error;
  } finally {
    await started.stop();
  }
  const rows = new Database(path).query("select number from orders order by number").all();
  expect(rows).toEqual([{ number: "A1" }, { number: "B1" }, { number: "B1-audit" }]);
}, 180_000);
