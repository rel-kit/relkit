/**
 * `findMany` with `page` and `perPage` on SQLite: a middle page, the last page, a page past the
 * end, the default and the largest page size, and the argument rules.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
import type { Pagination } from "../../src/database/index.js";
import { openMemory } from "./fixtures.js";

let active: Awaited<ReturnType<typeof openMemory>>;
beforeAll(async () => {
  active = await openMemory();
  await active.context.users.insertMany({
    data: Array.from({ length: 100 }, (_, index) => ({
      email: `${index}@x`,
      status: index < 95 ? ("open" as const) : ("closed" as const),
    })),
  });
});
afterAll(() => active.close());

test("a page, the last page and a page past the end", async () => {
  const db = active.context;
  const page = await db.users.findMany({
    where: { status: "open" },
    orderBy: { id: "asc" },
    page: 3,
    perPage: 20,
  });
  expect(page.rows.map((row) => row.id)).toEqual(
    Array.from({ length: 20 }, (_, index) => 41 + index),
  );
  expect({ ...page, rows: undefined }).toEqual({
    rows: undefined,
    total: 95,
    page: 3,
    perPage: 20,
    lastPage: 5,
    nextPage: 4,
  });
  const last = await db.users.findMany({ where: { status: "open" }, page: 5, perPage: 20 });
  expect([last.rows.length, last.nextPage]).toEqual([15, null]);
  const past = await db.users.findMany({ where: { status: "open" }, page: 9, perPage: 20 });
  expect([past.rows.length, past.total, past.nextPage]).toEqual([0, 95, null]);
});

test("perPage defaults to 20 and is at most 100; the rules fail before any statement", async () => {
  const db = active.context;
  const first = await db.users.findMany({ page: 1 });
  expect([first.rows.length, first.perPage, first.lastPage]).toEqual([20, 20, 5]);
  await expect(db.users.findMany({ page: 1, perPage: 500 })).rejects.toMatchObject({
    code: "RELKIT_DB_PAGE",
  });
  await expect(db.users.findMany({ page: 0 })).rejects.toMatchObject({ code: "RELKIT_DB_PAGE" });
  // @ts-expect-error -- page and limit together.
  await expect(db.users.findMany({ page: 1, limit: 10 })).rejects.toMatchObject({
    code: "RELKIT_DB_PAGE",
  });
  // @ts-expect-error -- perPage without page.
  await expect(db.users.findMany({ perPage: 10 })).rejects.toMatchObject({
    code: "RELKIT_DB_PAGE",
  });
  expect(await db.users.findMany({ limit: 10, offset: 20 })).toHaveLength(10);
});

test("an optional page is typed as a page or rows, and Pagination passes on", async () => {
  const db = active.context;
  const page: number | undefined = undefined as number | undefined;
  const either = await db.users.findMany({ page });
  // @ts-expect-error -- a page or rows, so rows is not known to exist.
  void either.rows;
  expect(Array.isArray(either)).toBe(true);
  const open = (pagination: Pagination) =>
    db.users.findMany({ where: { status: "open" }, ...pagination });
  const typed = await open({ page: 2, perPage: 50 });
  expect([typed.rows.length, typed.nextPage]).toEqual([45, null]);
});
