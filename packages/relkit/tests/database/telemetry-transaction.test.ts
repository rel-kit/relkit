/**
 * The invocation transaction and slow statements in telemetry: the transaction of an invocation is
 * a `relkit.database.transaction` span under the function, opened by the first write and ended with
 * a `commit` or `rollback` outcome around the writes; an explicit `transaction` records its outcome
 * too; a statement at least `slowQueryMs` slow writes one `warn` record with its text and trace.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { runDatabaseInvocation } from "../../src/database/database-invocation.js";
import type { Database } from "../../src/database/index.js";
import type { DatabaseTelemetryRecord } from "../../src/database/database-telemetry.types.js";
import type { database } from "./fixtures.js";
import { openTraced, traced } from "./telemetry-harness.js";

type Db = Database<typeof database>;
const records: DatabaseTelemetryRecord[] = [];
let active: Awaited<ReturnType<typeof openTraced>>;
beforeEach(async () => {
  active = await openTraced({
    settings: { slowQueryMs: 0 },
    log: (record) => records.push(record),
  });
  // The schema statements of the fixture are not part of the tests.
  records.length = 0;
});
afterEach(() => active.close());

const invoke = (run: (db: Db) => Promise<void>) =>
  runDatabaseInvocation(new Map([["main", active]]) as never, {}, (invocation) =>
    run(invocation.database("main") as Db),
  );

test("the invocation's transaction span wraps its writes with a commit or rollback outcome", async () => {
  const committed = await traced(() =>
    invoke(async (db) => {
      await db.users.findMany();
      await db.users.insert({ data: { email: "t@x" } });
      await db.users.update({ where: { email: "t@x" }, data: { active: false } });
    }),
  );
  const span = committed.spans.find((item) => item.name === "relkit.database.transaction")!;
  expect(span.parentSpanId).toBe(committed.rootId);
  expect(span.attributes).toMatchObject({
    "relkit.database.outcome": "commit",
    "relkit.database.profile": "default",
    "db.operation.name": "transaction",
  });
  const rolledBack = await traced(async () => {
    await invoke(async (db) => {
      await db.users.insert({ data: { email: "r@x" } });
      throw new Error("handler failed");
    }).catch(() => undefined);
  });
  const rollback = rolledBack.spans.find((item) => item.name === "relkit.database.transaction")!;
  expect(rollback.attributes?.["relkit.database.outcome"]).toBe("rollback");
  // The handler's failure is on the function span; the rollback it causes is not an error.
  expect(rollback.attributes).not.toHaveProperty("relkit.outcome");
  expect(span.attributes).not.toHaveProperty("relkit.outcome");
  const insert = rolledBack.spans.find((item) => item.name === "relkit.database.insert")!;
  const times = (item: { startedAt?: unknown; completedAt?: unknown }) => [
    Date.parse(String(item.startedAt)),
    Date.parse(String(item.completedAt)),
  ];
  const [txStart, txEnd] = times(rollback as never);
  const [writeStart, writeEnd] = times(insert as never);
  expect(writeStart! + 1).toBeGreaterThanOrEqual(txStart!);
  expect(writeEnd!).toBeLessThanOrEqual(txEnd! + 1);
  expect(await active.context.users.count({ where: { email: "r@x" } })).toBe(0);
});

test("an explicit transaction records its outcome", async () => {
  const { spans } = await traced(async () => {
    await active.context
      .transaction(async (tx) => {
        await tx.users.insert({ data: { email: "x@x" } });
        throw new Error("undo");
      })
      .catch(() => undefined);
    await active.context.transaction(async (tx) => tx.users.count());
  });
  const outcomes = spans
    .filter((span) => span.name === "relkit.database.transaction")
    .map((span) => span.attributes?.["relkit.database.outcome"]);
  expect(outcomes).toEqual(["rollback", "commit"]);
});

test("an explicit transaction rolled back by a throw ends with an error status", async () => {
  const { spans, failures } = await traced(async () => {
    await invoke(async (db) => {
      await db.users.insert({ data: { email: "inner@x" } });
      await db
        .transaction(async (tx) => {
          await tx.users.insert({ data: { email: "undo@x" } });
          throw new Error("undo secret");
        })
        .catch(() => undefined);
    });
  });
  const transactions = spans.filter((span) => span.name === "relkit.database.transaction");
  expect(transactions).toHaveLength(2);
  const outcome = (value: string) =>
    transactions.find((span) => span.attributes?.["relkit.database.outcome"] === value);
  const [explicit, implicit] = [outcome("rollback"), outcome("commit")];
  // The status exporters and the Inspector read: OTLP code 2 for any outcome but success.
  expect(explicit!.attributes).toMatchObject({
    "relkit.database.outcome": "rollback",
    "relkit.outcome": "defect",
    "error.message": "database.transaction failed",
  });
  expect((explicit as { outcome?: string }).outcome).toBe("defect");
  expect(failures).toContain("database.transaction failed");
  expect(JSON.stringify(spans)).not.toContain("undo secret");
  // The invocation's own transaction committed the first insert.
  expect(implicit!.attributes?.["relkit.database.outcome"]).toBe("commit");
  expect(implicit!.attributes).not.toHaveProperty("relkit.outcome");
  expect(await active.context.users.count({ where: { email: "inner@x" } })).toBe(1);
  expect(await active.context.users.count({ where: { email: "undo@x" } })).toBe(0);
});

test("a slow statement writes a warn record with its text and trace", async () => {
  const { rootId } = await traced(async () => {
    await active.context.users.count({ where: { email: "slow-secret@x" } });
  });
  const slow = records.filter((record) => record.fields.code === "RELKIT_DB_SLOW_QUERY");
  expect(slow).toHaveLength(1);
  expect(slow[0]).toMatchObject({ level: "warn", fields: { entity: "User", profile: "default" } });
  expect(String(slow[0]!.fields.statement)).toMatch(/^select count/);
  expect(typeof slow[0]!.fields.traceId).toBe("string");
  expect(slow[0]!.fields.spanId).not.toBe(rootId);
  expect(JSON.stringify(records)).not.toContain("slow-secret@x");
});
