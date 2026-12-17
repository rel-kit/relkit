/**
 * The adoption plan of one `relkit db migrate create` (design D15, task 5.7): a table is taken over
 * only when it holds every column of the imported table, and `--adopt-tables` is refused on MySQL.
 */
import { describe, expect, it } from "vitest";
import type { MikroORM } from "@mikro-orm/core";
import { planAdoption } from "../../src/database/migration-adopt-plan.js";

/** A service that declares `pay_payments` and whose database holds the given tables. */
function service(tables: readonly string[]): MikroORM {
  const meta = {
    tableName: "pay_payments",
    properties: { id: { fieldNames: ["id"] }, amount: { fieldNames: ["amount"] } },
  };
  return {
    em: {
      getConnection: () => ({}),
      getPlatform: () => ({
        getSchemaHelper: () => ({
          tableExists: async (_: never, name: string) => tables.includes(name),
        }),
      }),
    },
    getMetadata: () => ({ getAll: () => new Map([["Payment", meta]]) }),
  } as unknown as MikroORM;
}

/** A migrator whose last snapshot records the given tables and columns. */
function snapshot(tables: Readonly<Record<string, readonly string[]>>) {
  return {
    getSchemaFromSnapshot: async () => ({
      getTables: () =>
        Object.entries(tables).map(([name, columns]) => ({
          name,
          getColumns: () => columns.map((column) => ({ name: column })),
        })),
    }),
  };
}

const imported = [{ table: "pay_payments", source: "payments" }];

describe("planAdoption", () => {
  it("takes over a recorded table that holds every column", async () => {
    const plan = await planAdoption(
      service(["payments"]),
      snapshot({ payments: ["id", "amount"] }),
      {
        dialect: "postgres",
        imported,
        adoptTables: true,
      },
    );
    expect(plan).toEqual({
      dialect: "postgres",
      adoptions: [{ table: "pay_payments", from: "payments" }],
      rename: true,
    });
  });

  it("leaves a table that lacks a column", async () => {
    const plan = await planAdoption(
      service(["payments"]),
      snapshot({ payments: ["id", "total"] }),
      {
        dialect: "postgres",
        imported,
        adoptTables: true,
      },
    );
    expect(plan).toBeUndefined();
  });

  it("refuses --adopt-tables on MySQL", async () => {
    const planned = planAdoption(service(["payments"]), snapshot({ payments: ["id", "amount"] }), {
      dialect: "mysql",
      imported,
      adoptTables: true,
    });
    await expect(planned).rejects.toMatchObject({ name: "MigrationAdoptionRefused" });
  });

  it("reads no snapshot without imports", async () => {
    const plan = await planAdoption(service([]), {}, { dialect: "sqlite" });
    expect(plan).toBeUndefined();
  });
});
