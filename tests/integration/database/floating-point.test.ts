/** Large SQLite REAL values survive the repository's insert, read and update unchanged. */
import { expect, test } from "bun:test";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import { activateDatabaseService } from "relkit/database/server";
import { sqliteDialect } from "relkit/runtime/bun/sqlite";

const Sample = defineEntity("Sample", (t) => ({ id: t.integer().primary(), value: t.float() }));

test("portable CRUD preserves large native SQLite REAL values", async () => {
  const active = await activateDatabaseService(defineDatabase({ entities: { samples: Sample } }), {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect,
  });
  try {
    await active.createSchema();
    const samples = active.context.samples;
    await active.context.query(sql`insert into samples (id, value) values (${1}, ${1e20})`);
    expect(await samples.findMany()).toEqual([{ id: 1, value: 1e20 }]);
    expect(await samples.insert({ data: { id: 2, value: -1e100 } })).toEqual({
      id: 2,
      value: -1e100,
    });
    expect(await samples.update({ where: { id: 2 }, data: { value: 1e100 } })).toEqual({
      id: 2,
      value: 1e100,
    });
    expect(await samples.findOne({ where: { id: 3 } })).toBe(null);
  } finally {
    await active.close();
  }
});
