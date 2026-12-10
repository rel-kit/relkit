/**
 * `transaction: "per-call" | "invocation"`: the declared mode and its defaults (a streaming output
 * and an agent function write per call), a declared error that keeps its row only per call, an
 * explicit `transaction` inside a per-call function, and one `RELKIT_DB_LONG_TRANSACTION` report
 * for a transaction held past the threshold, which is not cut.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineFunction } from "../../src/functions/define-function.js";
import { streamOf } from "../../src/functions/stream.js";
import { defineEventFunction } from "../../src/events/define-event-function.js";
import {
  runDatabaseInvocation,
  transactionModeOf,
} from "../../src/database/database-invocation.js";
import { s as z } from "../../src/schema/index.js";
import type { Database } from "../../src/database/index.js";
import { database, openMemory } from "./fixtures.js";

type Db = Database<typeof database>;
let active: Awaited<ReturnType<typeof openMemory>>;
beforeEach(async () => {
  active = await openMemory();
});
afterEach(() => active.close());

test("the declared mode and the defaults of streaming outputs, agent functions and event functions", async () => {
  const handler = async () => ({});
  const plain = defineFunction({
    id: "a.plain",
    input: z.object({}),
    output: z.object({}),
    handler,
  });
  const perCall = defineFunction({
    id: "a.per-call",
    input: z.object({}),
    output: z.object({}),
    transaction: "per-call",
    handler,
  });
  expect([(plain as { transaction?: string }).transaction, perCall.transaction]).toEqual([
    undefined,
    "per-call",
  ]);
  const streaming = defineFunction({
    id: "a.stream",
    input: z.object({}),
    output: streamOf(z.string()),
    handler: async function* () {
      yield "x";
    },
  });
  expect((streaming as { transaction?: string }).transaction).toBe("per-call");
  const opted = defineEventFunction({
    id: "a.on-placed",
    event: "orders.placed" as never,
    delivery: "durable",
    transaction: "per-call",
    handler: async () => {},
  });
  expect((opted as { transaction?: string }).transaction).toBe("per-call");
  expect(() =>
    defineFunction({
      id: "a.bad",
      input: z.object({}),
      output: z.object({}),
      transaction: "always" as never,
      handler,
    }),
  ).toThrow("per-call");
  expect(transactionModeOf(undefined)).toBe("invocation");
  expect(transactionModeOf({ generated: { generatedBy: "agent" } })).toBe("per-call");
  expect(
    transactionModeOf({ transaction: "invocation", generated: { generatedBy: "agent" } }),
  ).toBe("invocation");
});

test("a declared error loses the write per invocation and keeps it per call", async () => {
  const services = new Map([["main", active]]) as never;
  const failure = new Error("declined");
  await expect(
    runDatabaseInvocation(services, {}, async (invocation) => {
      await (invocation.database("main") as Db).users.insert({ data: { email: "invocation@x" } });
      throw failure;
    }),
  ).rejects.toBe(failure);
  // Per call there are no invocation sessions: the handler's repositories commit each write.
  await expect(
    (async () => {
      await active.context.users.insert({ data: { email: "per-call@x" } });
      await active.context.transaction(async (tx) =>
        tx.users.insert({ data: { email: "explicit@x" } }),
      );
      throw failure;
    })(),
  ).rejects.toBe(failure);
  expect(
    (await active.context.users.findMany({ orderBy: { id: "asc" } })).map((row) => row.email),
  ).toEqual(["per-call@x", "explicit@x"]);
});

test("a transaction held past the threshold is reported once and still commits", async () => {
  const reports: string[] = [];
  await runDatabaseInvocation(
    new Map([["main", active]]) as never,
    {
      functionId: "orders.slow",
      longTransactionMs: 20,
      report: (report) => reports.push(`${report.code} ${report.message}`),
    },
    async (invocation) => {
      await (invocation.database("main") as Db).users.insert({ data: { email: "slow@x" } });
      await new Promise((resolve) => setTimeout(resolve, 80));
    },
  );
  expect(reports).toHaveLength(1);
  expect(reports[0]).toMatch(
    /^RELKIT_DB_LONG_TRANSACTION orders\.slow has held a transaction on main for \d+ ms/,
  );
  expect(await active.context.users.count()).toBe(1);
});
