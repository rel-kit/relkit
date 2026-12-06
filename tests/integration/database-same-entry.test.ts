/**
 * The generated server, through its provider registry, writes a durable event and a job run on the
 * Postgres entry of its `relkit/database` service in the invocation's transaction: they commit with
 * the handler's row, a rollback removes all three, a publish and a trigger before the first write
 * and in a handler that writes nothing else commit with it, the returned run id names the stored
 * run, and a `"per-call"` function writes each row as it goes. Needs `RELKIT_TEST_DOCKER=1` or
 * `RELKIT_TEST_POSTGRES_URL`.
 */
import { afterAll, afterEach, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { startProject } from "../../packages/cli/src/commands/start.ts";
import {
  acquirePostgres,
  postgresAvailable,
  type TestPostgres,
} from "../../integrations/packages/postgres/tests/postgres-harness.ts";
import { roots } from "../container/lifecycle.fixture.ts";
import { sameEntryProject } from "./database-same-entry.fixture.ts";

let database: TestPostgres | undefined;
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});
afterAll(async () => database?.close());

/** Counts the rows of one table that match a condition. */
async function count(table: string, where: string): Promise<number> {
  const rows = await database!.query(`select count(*)::int as n from ${table} where ${where}`);
  return Number(rows[0]?.n);
}

test.skipIf(!postgresAvailable)(
  "events and job runs on the database's Postgres entry commit with the handler",
  async () => {
    database = (await acquirePostgres())!;
    await database.query(
      `create table orders (id serial primary key, number text unique not null)`,
    );
    const root = await sameEntryProject();
    expect((await buildProject({ projectRoot: root })).ok).toBe(true);
    const started = await startProject({
      projectRoot: root,
      port: 0,
      healthTimeoutMs: 20_000,
      environment: {
        NODE_ENV: "production",
        DATABASE_URL: database.url,
        RELKIT_WORKER_ROLE: "api",
      },
    });
    const place = async (path: string, body: object) => {
      const response = await fetch(`http://127.0.0.1:${started.port}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: `http://127.0.0.1:${started.port}` },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: (await response.json()) as Record<string, string> };
    };
    try {
      const placed = await place("/orders", { number: "A1", fail: false });
      expect(placed.status).toBe(200);
      expect(await count("orders", `number = 'A1'`)).toBe(1);
      // Written in the transaction, not held: the run id is the store's own, not a held UUIDv7.
      expect(placed.body.runId).toStartWith("run_");
      // The returned run id names the stored run, and the event row is the returned instance.
      expect(await count("relkit_job_runs", `run_id = '${placed.body.runId}'`)).toBe(1);
      expect(await count("relkit_event_outbox", `instance_id = '${placed.body.instanceId}'`)).toBe(
        1,
      );

      const nothingElse = await place("/orders", { fail: false });
      expect(nothingElse.status).toBe(200);
      expect(await count("relkit_job_runs", `run_id = '${nothingElse.body.runId}'`)).toBe(1);
      expect(
        await count("relkit_event_outbox", `instance_id = '${nothingElse.body.instanceId}'`),
      ).toBe(1);

      const runs = await count("relkit_job_runs", "true");
      const events = await count("relkit_event_outbox", "true");
      expect((await place("/orders", { number: "B1", fail: true })).status).toBe(500);
      expect(await count("orders", `number = 'B1'`)).toBe(0);
      expect(await count("relkit_job_runs", "true")).toBe(runs);
      expect(await count("relkit_event_outbox", "true")).toBe(events);

      // Per call: each write commits as it goes, so the failure keeps all three.
      expect((await place("/orders/per-call", { number: "C1", fail: true })).status).toBe(500);
      expect(await count("orders", `number = 'C1'`)).toBe(1);
      expect(await count("relkit_job_runs", "true")).toBe(runs + 1);
      expect(await count("relkit_event_outbox", "true")).toBe(events + 1);
    } finally {
      await started.stop();
    }
  },
  180_000,
);
