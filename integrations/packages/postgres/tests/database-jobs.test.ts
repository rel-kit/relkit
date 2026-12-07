/**
 * A job run triggered in an invocation of a `relkit/database` service on the same Postgres entry is
 * written through the invocation's MikroORM transaction: a worker leases it only after the commit,
 * a rollback leaves no run, a trigger before the first write and in a handler that writes nothing
 * else commits with the handler, and a repeated idempotency key returns the first run. The steps
 * mirror the server's `submitInTransaction`: `prepareSubmit`, then a session write.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { defineDatabase, defineEntity } from "relkit/database";
import type { NativeSubmission } from "relkit/jobs/adapter";
import {
  activateDatabaseService,
  runDatabaseInvocation,
  type DatabaseInvocation,
} from "relkit/database/server";
import { createPostgresJobsRuntime, type PostgresJobsRuntime } from "../src/runtime/index.js";
import { contextFor, recordingExecutor, submission } from "./jobs-fixtures.js";
import { acquirePostgres, postgresAvailable } from "./postgres-harness.js";

const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
const service = defineDatabase({ entities: { orders: Order } });

/** Submits through the invocation's transaction, as the generated server does. */
async function trigger(
  invocation: DatabaseInvocation,
  jobs: PostgresJobsRuntime,
  request: NativeSubmission,
) {
  const prepared = jobs.prepareSubmit(request, contextFor("default"));
  const rows = await invocation
    .session("main")
    .port.write((em) => em.execute(prepared.text, [...prepared.parameters], "all"));
  return prepared.receipt(rows as unknown[]);
}

describe.skipIf(!postgresAvailable)("job runs through the invocation's transaction", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  test("a worker leases a run only after the commit, and a rollback removes it", async () => {
    const database = (await acquirePostgres())!;
    cleanups.push(database.close);
    const jobs = createPostgresJobsRuntime({ url: database.url, service: "default" });
    cleanups.push(jobs.close);
    const { executor, calls } = recordingExecutor();
    const active = await activateDatabaseService(service, {
      connection: { entry: "default", adapterId: "postgres", url: database.url },
      postgresDriver: () => import("../src/database/index.js"),
    });
    cleanups.push(active.close);
    await active.createSchema();
    // The tables exist once the runtime has run one operation of its own.
    await jobs.submit(submission("warm-up"), contextFor("default"));
    while (await jobs.processNext(executor));
    const services = new Map([["main", active]]) as never;
    const first = await runDatabaseInvocation(services, {}, async (invocation) => {
      const handle = await trigger(invocation, jobs, submission("before-first-write"));
      await (invocation.database("main") as typeof active.context).orders.insert({
        data: { number: "A1" },
      });
      // Not committed yet: the worker finds nothing.
      expect(await jobs.processNext(executor)).toBe(false);
      return handle;
    });
    expect(
      await database.query(`select run_id from relkit_job_runs where run_id = '${first.runId}'`),
    ).toHaveLength(1);
    await runDatabaseInvocation(services, {}, async (invocation) => {
      const once = await trigger(
        invocation,
        jobs,
        submission("no-writes", { idempotencyKey: "k1" }),
      );
      const twice = await trigger(
        invocation,
        jobs,
        submission("no-writes", { idempotencyKey: "k1" }),
      );
      expect(twice).toMatchObject({ runId: once.runId, duplicate: true });
    });
    await expect(
      runDatabaseInvocation(services, {}, async (invocation) => {
        await trigger(invocation, jobs, submission("rolled-back"));
        throw new Error("declined");
      }),
    ).rejects.toThrow("declined");
    while (await jobs.processNext(executor));
    const inputs = calls.map((call) => (call.input as { value: string }).value ?? call.input);
    expect(inputs.sort()).toEqual(["before-first-write", "no-writes", "warm-up"]);
  });

  test("a run submitted with RelKit's run id is stored under it", async () => {
    const database = (await acquirePostgres())!;
    cleanups.push(database.close);
    const jobs = createPostgresJobsRuntime({ url: database.url, service: "default" });
    cleanups.push(jobs.close);
    const runId = "0193f4c2-7b1e-7a2b-8c3d-4e5f6a7b8c9d";
    const handle = await jobs.submit(
      submission("held", { runId, idempotencyKey: runId }),
      contextFor("default"),
    );
    expect(handle).toMatchObject({ runId });
    expect(await jobs.get(runId, contextFor("default"))).toMatchObject({ runId, status: "queued" });
  });
});
