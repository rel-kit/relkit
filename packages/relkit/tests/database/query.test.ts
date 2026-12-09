/**
 * `database.query` with `sql` and `raw` on SQLite: values are bound and never joined into the
 * text, the statement runs in an explicit transaction as `tx.query`, and later reads see its
 * writes.
 */
import { afterEach, beforeEach, expect, test } from "vitest";
import { raw, sql } from "../../src/database/index.js";
import { openMemory } from "./fixtures.js";

let active: Awaited<ReturnType<typeof openMemory>>;
beforeEach(async () => {
  active = await openMemory();
});
afterEach(() => active.close());

test("sql binds values and raw inserts trusted text", () => {
  const evil = "x'); drop table users; --";
  const inner = sql`email = ${evil}`;
  const statement = sql`select * from ${raw("users")} where ${inner} and id > ${1}`;
  expect(statement.text).toBe("select * from users where email = ? and id > ?");
  expect(statement.parameters).toEqual([evil, 1]);
});

test("query runs bound statements, inside tx.query, and later reads see its writes", async () => {
  const db = active.context;
  const evil = "x'); drop table users; --";
  await db.users.insert({ data: { email: "q@x" } });
  expect(
    await db.query<{ n: number }>(sql`select count(*) as n from users where email = ${evil}`),
  ).toEqual([{ n: 0 }]);
  expect(await db.users.count()).toBe(1);
  await expect(
    db.transaction(async (tx) => {
      await tx.query(sql`update users set active = ${false} where email = ${"q@x"}`);
      expect((await tx.users.findMany())[0]?.active).toBe(false);
      throw new Error("undo");
    }),
  ).rejects.toThrow("undo");
  expect((await db.users.findMany())[0]?.active).toBe(true);
  await db.query(sql`update users set active = ${false}`);
  expect((await db.users.findMany())[0]?.active).toBe(false);
  // @ts-expect-error -- MikroORM's entity manager is not on the database.
  void db.em;
  await expect(db.query("select 1" as never)).rejects.toThrow("sql`");
});
