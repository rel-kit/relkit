/**
 * The database spans of `relkit/database`: each repository call, `database.query` and
 * `transaction` is a `relkit.database.<op>` span under the active function, with the fixed label
 * set, the bounded attributes and their OpenTelemetry `db.*` names; a custom method is labelled
 * `extension`; a failure is traced as a bounded message while the caller gets the original error.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { sql } from "../../src/database/index.js";
import { databaseLabel } from "../../src/database/database-telemetry.js";
import { openTraced, traced } from "./telemetry-harness.js";

let active: Awaited<ReturnType<typeof openTraced>>;
beforeEach(async () => {
  active = await openTraced();
});
afterEach(() => active.close());

test("repository calls are relkit.database.<op> spans under the function", async () => {
  const db = active.context;
  const { spans, rootId } = await traced(async () => {
    await db.users.insert({ data: { email: "a@x" } });
    await db.users.insertMany({ data: [{ email: "b@x" }, { email: "c@x" }] });
    await db.users.findMany();
    await db.users.findOneOrFail({ where: { email: "a@x" } });
    await db.users.count();
    await db.users.update({ where: { email: "a@x" }, data: { active: false } });
    await db.users.updateMany({ where: { active: true }, data: { status: "open" } });
    await db.users.upsert({ where: { email: "d@x" }, create: { email: "d@x" }, update: {} });
    await db.users.delete({ where: { email: "d@x" } });
    await db.users.deleteMany({ where: { email: "c@x" } });
    await db.query(sql`select 1 as one`);
    await db.transaction(async (tx) => tx.users.count());
  });
  const names = spans.filter((span) => span.parentSpanId === rootId).map((span) => span.name);
  expect(names).toEqual([
    "relkit.database.insert",
    "relkit.database.insert",
    "relkit.database.findMany",
    "relkit.database.findOne",
    "relkit.database.count",
    "relkit.database.update",
    "relkit.database.update",
    "relkit.database.upsert",
    "relkit.database.delete",
    "relkit.database.delete",
    "relkit.database.query",
    "relkit.database.transaction",
  ]);
  const insert = spans.find((span) => span.name === "relkit.database.insert")!;
  expect(insert.attributes).toMatchObject({
    "relkit.database.profile": "default",
    "relkit.database.entity": "User",
    "relkit.database.target": "primary",
    "relkit.database.creates": 1,
    "db.system.name": "sqlite",
    "db.namespace": "default",
    "db.collection.name": "User",
    "db.operation.name": "insert",
  });
  const bulk = spans.filter((span) => span.name === "relkit.database.insert")[1]!;
  expect(bulk.attributes?.["relkit.database.rows"]).toBe(2);
  // No result row reaches a span: rows are never captured as output.
  expect(JSON.stringify(spans)).not.toContain("a@x");
});

test("a custom method is labelled extension and holds the built-ins it calls", async () => {
  const db = active.context;
  await db.users.insert({ data: { email: "e@corp.test" } });
  const { spans, rootId } = await traced(async () => {
    await db.users.byEmailDomain("corp.test");
  });
  const extension = spans.find((span) => span.name === "relkit.database.extension")!;
  expect(extension.parentSpanId).toBe(rootId);
  expect(spans.find((span) => span.name === "relkit.database.findMany")?.parentSpanId).toBe(
    extension.spanId,
  );
});

test("a failure is traced bounded and the caller gets the original error", async () => {
  const db = active.context;
  await db.users.insert({ data: { email: "dup@x" } });
  let thrown: unknown;
  const { failures } = await traced(async () => {
    thrown = await db.users.insert({ data: { email: "dup@x" } }).catch((error: unknown) => error);
  });
  expect(String(thrown)).toMatch(/unique|constraint/i);
  // Bounded: the operation and the coded failure, never a value.
  expect(failures).toContain("database.insert failed: RELKIT_DB_UNIQUE_VIOLATION");
  expect(JSON.stringify(failures)).not.toContain("dup@x");
});

test("labels are a fixed set", () => {
  expect(databaseLabel({ method: "findOneOrFail", builtIn: true })).toBe("findOne");
  expect(databaseLabel({ method: "deleteMany", builtIn: true })).toBe("delete");
  expect(databaseLabel({ method: "migrate", builtIn: true })).toBe("migrate");
  expect(databaseLabel({ method: "custom-secret", builtIn: false })).toBe("extension");
  expect(databaseLabel({ method: "custom-secret", builtIn: true })).toBe("extension");
});
