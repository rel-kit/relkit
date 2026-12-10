/**
 * A job triggered inside a database invocation on a SQLite application, held until the commit as
 * the generated server holds it, against a local Inngest dev server: nothing reaches Inngest before
 * the commit or after a rollback, and the event Inngest stores after the commit is named by the run
 * id the handler received. Runs when `RELKIT_TEST_INNGEST_URL` names a dev server
 * (`docker run -p 18288:8288 inngest/inngest inngest dev --no-discovery`).
 */
import { afterAll, expect, test } from "bun:test";
import { defineDatabase, defineEntity } from "relkit/database";
import {
  activateDatabaseService,
  runDatabaseInvocation,
  uuidv7,
  type DatabaseInvocation,
} from "relkit/database/server";
import { createJobsRuntime, runInJobsRuntime } from "relkit/jobs";
import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";
import { sqliteDialect } from "relkit/runtime/bun/sqlite";
import { createInngestRuntime } from "./src/runtime/index.ts";

const url = process.env.RELKIT_TEST_INNGEST_URL;
const Order = defineEntity("Order", (t) => ({ id: t.id(), number: t.string().unique() }));
const task = defineTask({
  id: "orders.export",
  version: "1",
  input: s.object({ number: s.string() }),
  output: s.object({}),
  handler: async () => ({}),
});

/** The ids of the events Inngest stored. */
async function stored(): Promise<readonly string[]> {
  const response = await fetch(`${url}/v1/events?limit=100`);
  const body = (await response.json()) as { data?: { id: string }[] };
  return (body.data ?? []).map((event) => event.id);
}

/** Waits up to five seconds for an event: the dev server stores events asynchronously. */
async function arrives(id: string): Promise<boolean> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if ((await stored()).includes(id)) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

const closers: (() => Promise<void>)[] = [];
afterAll(async () => {
  for (const close of closers.reverse()) await close();
});

test.skipIf(url === undefined)(
  "Inngest receives a held trigger only after the commit, named by its run id",
  async () => {
    const active = await activateDatabaseService(defineDatabase({ entities: { orders: Order } }), {
      connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
      sqliteDialect,
    });
    closers.push(active.close);
    await active.createSchema();
    let invocation: DatabaseInvocation | undefined;
    const adapter = createInngestRuntime({ appId: "relkit-held", baseUrl: url!, eventKey: "test" });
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
              send: async () => void (await submit()),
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
      expect(await stored()).not.toContain(handle.runId);
      return handle;
    });
    invocation = undefined;
    expect(reports).toEqual([]);
    expect(await arrives(handled.runId)).toBe(true);
    let dropped = "";
    await expect(
      runDatabaseInvocation(services, report, async (current) => {
        invocation = current;
        dropped = (await runInJobsRuntime(runtime, () => task.trigger({ number: "B1" }))).runId;
        throw new Error("declined");
      }),
    ).rejects.toThrow("declined");
    invocation = undefined;
    // Given the same wait as the committed one, the dropped trigger never arrives.
    expect(await arrives(dropped)).toBe(false);
  },
  60_000,
);
