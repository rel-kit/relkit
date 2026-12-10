/**
 * A job triggered inside a database invocation on a SQLite application, held until the commit as
 * the generated server holds it, against Trigger.dev's dev environment: the run Trigger.dev stores
 * after the commit carries the run id the handler received, as its `relkitRunId` metadata and its
 * idempotency key, so a repeated send names the same run; a rolled-back handler creates no run.
 * Runs when `TRIGGER_SECRET_KEY` holds a dev key (`tr_dev_`); no worker is needed, the runs stay
 * queued and are cancelled at the end.
 */
import { afterAll, expect, test } from "bun:test";
import { configure, runs } from "@trigger.dev/sdk/v3";
import { defineDatabase, defineEntity } from "relkit/database";
import {
  activateDatabaseService,
  runDatabaseInvocation,
  uuidv7,
  type DatabaseInvocation,
} from "relkit/database/server";
import { createJobsRuntime, runInJobsRuntime } from "relkit/jobs";
import type { RunHandle } from "relkit/contracts/jobs";
import { defineTask } from "relkit/tasks";
import { s as z } from "relkit/schema";
import { sqliteDialect } from "relkit/runtime/bun/sqlite";
import { createTriggerRuntime } from "./src/runtime/index.ts";

const key = process.env.TRIGGER_SECRET_KEY;
const live = key?.startsWith("tr_dev_") === true;
const baseUrl = process.env.TRIGGER_API_URL ?? "https://api.trigger.dev";
const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
const task = defineTask({
  id: "relkit-held-proof",
  version: "1",
  input: z.object({ number: z.string() }),
  output: z.object({}),
  handler: async () => ({}),
});

const created: string[] = [];
const closers: (() => Promise<void>)[] = [];
afterAll(async () => {
  for (const id of created) await runs.cancel(id).catch(() => undefined);
  for (const close of closers.reverse()) await close();
});

/** The RelKit run ids, by idempotency key, of the task's runs Trigger.dev stored in the last hour. */
async function stored(taskIdentifier: string): Promise<string[]> {
  const keys: string[] = [];
  for await (const run of runs.list({ taskIdentifier, period: "1h" })) {
    const detail = (await runs.retrieve(run.id)) as { idempotencyKey?: string };
    if (detail.idempotencyKey !== undefined) keys.push(detail.idempotencyKey);
  }
  return keys;
}

test.skipIf(!live)(
  "Trigger.dev receives a held trigger only after the commit, named by its run id",
  async () => {
    configure({ accessToken: key!, baseURL: baseUrl });
    const active = await activateDatabaseService(defineDatabase({ entities: { orders: Order } }), {
      connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
      sqliteDialect,
    });
    closers.push(active.close);
    await active.createSchema();
    let invocation: DatabaseInvocation | undefined;
    const sent = new Map<string, RunHandle>();
    const adapter = createTriggerRuntime({
      projectRef: "relkit-held-proof",
      baseUrl,
      secretKey: key!,
    });
    const runtime = createJobsRuntime({
      adapter,
      holdSubmission: (request) => {
        if (invocation === undefined) return undefined;
        const id = request.idempotencyKey ?? uuidv7();
        const current = invocation;
        return {
          id,
          hold: (handle, submit) => {
            current.hold({
              kind: "trigger",
              id,
              target: handle.jobId,
              send: async () => {
                const native = await submit();
                sent.set(id, native);
                created.push(native.runId);
              },
            });
            return Promise.resolve(handle);
          },
        };
      },
    });
    closers.push(runtime.close);
    const services = new Map([["main", active]]) as never;
    const reports: string[] = [];
    const report = { report: (value: { message: string }) => void reports.push(value.message) };

    const handled = await runDatabaseInvocation(services, report, async (current) => {
      invocation = current;
      const handle = await runInJobsRuntime(runtime, () => task.trigger({ number: "A1" }));
      await (current.database("main") as typeof active.context).orders.insert({
        data: { number: "A1" },
      });
      // Held: nothing was sent before the commit.
      expect(sent.size).toBe(0);
      return handle;
    });
    invocation = undefined;
    expect(reports).toEqual([]);
    const native = sent.get(handled.runId)!;
    expect(native.runId).toStartWith("run_");
    const run = (await runs.retrieve(native.runId)) as {
      taskIdentifier: string;
      metadata?: Record<string, unknown>;
      idempotencyKey?: string;
    };
    // The RelKit run id the handler received names the run at Trigger.dev.
    expect(run.metadata?.relkitRunId).toBe(handled.runId);
    expect(run.idempotencyKey).toBe(handled.runId);
    console.log(`relkit run ${handled.runId} -> trigger run ${native.runId}`);

    // Sent again with the same run id, Trigger.dev returns the same run: the id is its idempotency key.
    await runDatabaseInvocation(services, report, async (current) => {
      invocation = current;
      return runInJobsRuntime(runtime, () =>
        task.trigger({ number: "A1" }, { idempotencyKey: handled.runId }),
      );
    });
    invocation = undefined;
    expect(sent.get(handled.runId)!.runId).toBe(native.runId);

    let dropped = "";
    await expect(
      runDatabaseInvocation(services, report, async (current) => {
        invocation = current;
        dropped = (await runInJobsRuntime(runtime, () => task.trigger({ number: "B1" }))).runId;
        throw new Error("declined");
      }),
    ).rejects.toThrow("declined");
    invocation = undefined;
    expect(sent.has(dropped)).toBe(false);
    // At the service, the committed run is stored and the rolled-back one never was.
    // Trigger.dev lists a new run a few seconds after it stores it.
    let keys = await stored(run.taskIdentifier);
    for (let attempt = 0; attempt < 30 && !keys.includes(handled.runId); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      keys = await stored(run.taskIdentifier);
    }
    expect(keys).toContain(handled.runId);
    expect(keys).not.toContain(dropped);
  },
  60_000,
);
