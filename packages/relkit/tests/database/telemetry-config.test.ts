/**
 * `telemetry.database`: its defaults, its validation by `defineApp`'s telemetry normalization and
 * the graph validator, and the diagnostic one invocation gets when it repeats a statement shape
 * past the limit, as a loop that reads one row per item does.
 */
import { afterEach, expect, test } from "vitest";
import { databaseTelemetry } from "../../src/database/database-telemetry.js";
import { REPEATED_STATEMENT_LIMIT } from "../../src/database/database-logger.js";
import type { DatabaseTelemetryRecord } from "../../src/database/database-telemetry.types.js";
import { normalizeTelemetryConfiguration } from "../../src/observability/telemetry-config.js";
import { validateTelemetryConfiguration } from "../../src/graph/telemetry-validation.js";
import { openTraced, traced } from "./telemetry-harness.js";

const fail = (message: string): never => {
  throw new TypeError(message);
};

let active: Awaited<ReturnType<typeof openTraced>> | undefined;
afterEach(() => active?.close());

test("the defaults apply to each option left out", () => {
  expect(databaseTelemetry("default", "postgres").settings).toEqual({
    statements: "text",
    slowQueryMs: 200,
    maxStatementsPerSpan: 50,
    longTransactionMs: 5_000,
  });
  expect(databaseTelemetry("default", "sqlite", { settings: { slowQueryMs: 5 } }).settings).toEqual(
    { statements: "text", slowQueryMs: 5, maxStatementsPerSpan: 50, longTransactionMs: 5_000 },
  );
});

test("defineApp's normalization and the graph validator accept and reject the same values", () => {
  const database = { statements: "off", longTransactionMs: 10_000 } as const;
  expect(normalizeTelemetryConfiguration({ database }).database).toEqual(database);
  expect(() => validateTelemetryConfiguration({ database }, 0, fail)).not.toThrow();
  for (const [value, message] of [
    [{ statements: "all" }, "database.statements"],
    [{ longTransactionMs: 0 }, "database.longTransactionMs"],
    [{ maxStatementsPerSpan: 1.5 }, "database.maxStatementsPerSpan"],
    [{ slowQueryThreshold: 200 }, "database"],
  ] as const) {
    expect(() => normalizeTelemetryConfiguration({ database: value as never })).toThrow(message);
    expect(() => validateTelemetryConfiguration({ database: value }, 0, fail)).toThrow(message);
  }
});

test("one invocation repeating a statement shape gets one diagnostic", async () => {
  const records: DatabaseTelemetryRecord[] = [];
  active = await openTraced({ log: (record) => records.push(record) });
  const db = active.context;
  const ids: string[] = [];
  for (let index = 0; index < REPEATED_STATEMENT_LIMIT + 5; index += 1)
    ids.push(String((await db.users.insert({ data: { email: `n${index}@x` } })).id));
  records.length = 0;
  await traced(async () => {
    // The N+1 shape: one read per item of a list.
    for (const id of ids) await db.users.findOne({ where: { id: Number(id) } });
    await db.users.findMany();
  });
  const repeated = records.filter(
    (record) => record.fields.code === "RELKIT_DB_REPEATED_STATEMENT",
  );
  expect(repeated).toHaveLength(1);
  expect(repeated[0]).toMatchObject({ level: "warn", fields: { functionId: "orders.list" } });
  expect(String(repeated[0]!.fields.statement)).toMatch(/^select .* where .*= \?/);
  expect(repeated[0]!.message).toContain("orders.list");
  // Under the limit, nothing fires.
  records.length = 0;
  await traced(async () => {
    for (const id of ids.slice(0, REPEATED_STATEMENT_LIMIT))
      await db.users.findOne({ where: { id: Number(id) } });
  });
  expect(records).toHaveLength(0);
});
