/**
 * Statement events of `relkit/database`: each SQL statement is a `db.statement` event on its
 * database span with its text only, the read's `label` rides along, `statements: "off"` records
 * none, a span keeps `maxStatementsPerSpan` and counts the rest as dropped, and MikroORM's
 * `query-params` namespace stays off whatever its debug mode says. The last test fails when the
 * namespace is on, because MikroORM then writes the parameter values into the logged text.
 */
import { afterEach, expect, test } from "vitest";
import { sql } from "../../src/database/index.js";
import { databaseLogger } from "../../src/database/database-logger.js";
import { databaseTelemetry } from "../../src/database/database-telemetry.js";
import { openTraced, traced, type SpanRecord } from "./telemetry-harness.js";

let active: Awaited<ReturnType<typeof openTraced>> | undefined;
afterEach(() => active?.close());

const statements = (span: SpanRecord | undefined) =>
  (span?.events ?? []).filter((event) => event.name === "db.statement");

test("statements are text events with the read's label", async () => {
  active = await openTraced();
  const db = active.context;
  const { spans } = await traced(async () => {
    await db.users.findMany({ where: { email: "x@y" }, label: "users.by-email" });
  });
  const events = statements(spans.find((span) => span.name === "relkit.database.findMany"));
  expect(events).toHaveLength(1);
  expect(events[0]!.attributes).toMatchObject({
    "relkit.database.label": "users.by-email",
    "relkit.database.target": "primary",
  });
  expect(String(events[0]!.attributes["db.query.text"])).toMatch(/^select .* where .*= \?/);
  expect(JSON.stringify(spans)).not.toContain("x@y");
  expect(events[0]!.attributes["db.query.parameters"]).toBeUndefined();
});

test("statements: off records spans without statement events", async () => {
  active = await openTraced({ settings: { statements: "off" } });
  const db = active.context;
  const { spans } = await traced(async () => {
    await db.users.count();
  });
  const span = spans.find((item) => item.name === "relkit.database.count");
  expect(span).toBeDefined();
  expect(statements(span)).toHaveLength(0);
});

test("a span keeps maxStatementsPerSpan statements and reports the rest dropped", async () => {
  active = await openTraced({ settings: { maxStatementsPerSpan: 1 } });
  const db = active.context;
  await db.users.insert({ data: { email: "gone@x" } });
  const { spans } = await traced(async () => {
    // delete reads the row, then deletes it: two statements on one span.
    await db.users.delete({ where: { email: "gone@x" } });
    await db.transaction(async (tx) => {
      for (let index = 0; index < 3; index += 1) await tx.query(sql`select ${index} as n`);
    });
  });
  const deleted = spans.find((span) => span.name === "relkit.database.delete")!;
  expect(statements(deleted)).toHaveLength(1);
  expect(statements(deleted)[0]!.attributes["db.query.text"]).toMatch(/^select /);
  expect(deleted.attributes?.["relkit.database.statements.dropped"]).toBe(1);
  // Each statement lands on the span of the call that ran it, not on the enclosing transaction.
  const queries = spans.filter((span) => span.name === "relkit.database.query");
  expect(queries).toHaveLength(3);
  for (const query of queries) expect(statements(query)).toHaveLength(1);
});

test("MikroORM's query-params namespace stays off in every mode", async () => {
  for (const parameters of [false, true]) {
    const logger = databaseLogger(databaseTelemetry("default", "sqlite", { parameters }));
    logger.setDebugMode(true);
    logger.setDebugMode(["query", "query-params"]);
    expect(logger.isEnabled("query-params")).toBe(false);
    expect(logger.isEnabled("query-params", { debugMode: ["query-params"] })).toBe(false);
    expect(logger.isEnabled("query-params", { enabled: true })).toBe(false);
  }
  // End to end: with the namespace on, MikroORM would log the bound value inside the text.
  const secret = "synthetic-secret-param-7f3a";
  active = await openTraced({ parameters: true });
  active.orm.config.set("debug", ["query", "query-params"]);
  const db = active.context;
  const { spans } = await traced(async () => {
    await db.users.findMany({ where: { email: secret } });
  });
  const events = statements(spans.find((span) => span.name === "relkit.database.findMany"));
  expect(events).toHaveLength(1);
  expect(events[0]!.attributes["db.query.parameters"]).toBe("string, number");
  expect(JSON.stringify(spans)).not.toContain(secret);
});
